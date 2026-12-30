"""Managed Playwright execution. Only the live supervisor can authorize B01."""
from pathlib import Path
import json,os,sys,subprocess,uuid,re,time,platform,traceback
from windows import Job,pinned,process_status
from cache import ROOT,cleanup,receipt,check_report
from evidence import digest,stamp,put,read,seal,verify,interrupted


REPO=Path(__file__).resolve().parents[2]

def emit(data):
    print(json.dumps(data,ensure_ascii=False),flush=True)

def audit(action,only=None):
    reports=[]
    if not os.path.lexists(ROOT):
        return reports
    with pinned(ROOT):
        for run in ROOT.iterdir():
            if only and run.name!=only:
                continue
            try:
                with pinned(run):
                    if not re.fullmatch('[0-9a-f]{32}',run.name):
                        reports.append(dict(run=run.name,path=str(run),state='review',error='unregistered; not traversed'))
                        continue
                    if not os.path.lexists(run/'report.json') and os.path.lexists(run/'run.json'):
                        pid=read(run/'run.json')['pid']
                        if process_status(pid)=='active or reused' and action=='before':
                            reports.append(dict(run=run.name,state='review',error='possibly active; not scanned'))
                            continue
                    report=read(run/'report.json')
                    if report['run']!=run.name or report['state'] not in ('complete','protected'):
                        raise ValueError('unknown or incomplete end record')
                    if report['state']=='complete' and read(run/'receipt.json')['report.json']!=digest(run/'report.json'):
                        raise ValueError('missing or damaged receipt')
                    if action in ('before','interrupted'):
                        continue
                    if action=='verify':
                        if report['state']=='complete':
                            check_report(run,report)
                        else:
                            verify(run)
                        report['verified']=True
                    reports.append(report)
            except Exception as exc:
                try:
                    with pinned(run):
                        if action=='verify' and os.path.lexists(run/'seal.json'):
                            verify(run)
                        report=interrupted(run)
                        if action=='verify' and os.path.lexists(run/'seal.json'):
                            report['evidenceIntact']=True
                except Exception as unsafe:
                    report={'run':run.name,'path':str(run),'reasons':[str(unsafe)]}
                report.update(state='review',error=str(exc))
                reports.append(report)
    return reports

def worker(cmd,log,job):
    # The child cannot spawn Playwright until enrolled. No kill-on-close:
    # an interrupted run stays protected even if descendants survive.
    child=subprocess.Popen([sys.executable,'-B',__file__,'_child',*cmd],
        stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
    try:
        job.attach(child)
        child.stdin.write(b'go\n')
    finally:
        child.stdin.close()
    for line in child.stdout:
        log.write(line)
        sys.stdout.buffer.write(line)
        sys.stdout.buffer.flush()
    code=child.wait()
    deadline=time.monotonic()+5
    while job.count() and time.monotonic()<deadline:
        time.sleep(.05)
    return code

def launch(args,dry=False,probe=False):
    if '--' in args or any(a.startswith(('--output','--config','--reporter','--ui','--debug','--watch','--trace','-c')) for a in args):
        raise ValueError('Managed runs allocate their own fresh output and reporter')
    for item in audit('before'):
        print('Protected prior run',item['run'],item.get('error'),item.get('files'),item.get('bytes'))
    if not os.path.lexists(ROOT):
        with pinned(ROOT.parent):
            ROOT.mkdir(exist_ok=True)
    with pinned(ROOT):
        run=ROOT/uuid.uuid4().hex
        run.mkdir()
        with pinned(run):
            return execute(run,args,dry,probe)

def execute(run,args,dry,probe):
    start=time.monotonic()
    (run/'ledger').mkdir()
    exe=os.environ.get('DAYFLOW_TEST_EXE')
    cmd=[os.environ['DAYFLOW_NODE'],str(REPO/'node_modules/@playwright/test/cli.js'),'test',*args,
         '--output='+str(run/'out')]
    if probe:
        cmd.append('--config=tests/workspace/probes.config.ts')
    meta=dict(run=run.name,pid=os.getpid(),start=stamp(),commit=subprocess.check_output(
        ['git','rev-parse','HEAD'],text=True).strip(),environment=platform.platform(),
        source='packaged' if exe else 'source',exe=exe,command=cmd,probe=probe,dry=dry)
    put(run/'run.json',meta)
    print('Managed run',run,flush=True)
    os.environ.update(DAYFLOW_RUN=str(run),DAYFLOW_RUN_ID=run.name)
    job=Job()
    try:
        with (run/'playwright.log').open('xb',buffering=0) as log:
            code=worker(cmd,log,job)
        meta.update(end=stamp(),exit=code,active=job.count())

        report=dict(passed=None,failed=None,retries=None,interrupted=1,protectedFiles=None,protectedBytes=None,
                    freeDelta=None,cleanupSeconds=None,dry=dry,testSeconds=round(time.monotonic()-start,3),run=run.name,runs=1,path=str(run),state='review',testExit=code,
                    candidates=0,deleted=[],deletedDirectories=0,logicalBytes=0,errors=[],skips=[])
        try:
            put(run/'finished.json',meta)
            if meta['active']:
                raise ValueError('active job descendants')
            data=seal(run,meta)
            verify(run)
            counts=data['counts']
            report.update(passed=counts.get('passed',0),failed=sum(counts.get(k,0) for k in ('failed','timedOut')),
                          retries=counts['retries'],interrupted=int(data['interrupted']),
                          protectedFiles=data['protectedFiles'],protectedBytes=data['protectedBytes'])
            if data['interrupted']:
                report['issues']=data['issues']
                report['skips'].extend(data['issues'])
            else:
                cleanup(run,data,job,report)
        except Exception as exc:
            traceback.print_exc()
            report['errors'].append(str(exc))
            report['state']='review'
        report.update(deletedFiles=len(report['deleted']),skipped=len(report['skips']),
                      totalSeconds=round(time.monotonic()-start,3))
        try:
            put(run/'report.json',report)
            if report['state']=='complete':
                put(run/'receipt.json',receipt(run))
        except Exception as exc:
            report['state']='review'
            report['errors'].append(str(exc))
        print('Workspace',report['state'],report['deletedFiles'],'files removed,',report['skipped'],'skipped')
        emit({k:v for k,v in report.items() if k not in ('deleted','skips')})
        return code
    finally:
        job.close()

def main(argv):
    action,*args=argv or ['scan']
    if action=='_child':
        if sys.stdin.buffer.readline()!=b'go\n':
            return 2
        return subprocess.call(args,stdin=subprocess.DEVNULL)
    if action=='selftest':
        import unittest,checks,review_checks
        suite=unittest.TestSuite(unittest.defaultTestLoader.loadTestsFromModule(module)
                                 for module in (checks,review_checks))
        return int(not unittest.TextTestRunner(verbosity=2).run(suite).wasSuccessful())
    if action=='clean' and len(args)==1 and re.fullmatch('[0-9a-f]{32}',args[0]):
        reports=audit('verify',args[0])
        emit(dict(run=args[0],deletedFiles=0,state='closed or unknown; no replay',
                  verified=bool(reports and reports[0].get('verified'))))
        return int(not reports or not reports[0].get('verified'))
    if action in ('run','dry-run','probe','clean'):
        return launch(args,action=='dry-run',action=='probe')
    if action not in ('scan','verify','interrupted'):
        raise ValueError('Use run, dry-run, clean, scan, interrupted or verify')
    reports=audit(action,args[0] if args else None)
    print(action,len(reports),'runs,',sum(r['state']=='review' for r in reports),'need review')
    emit(reports)
    return int(action=='verify' and (not reports or any(not r.get('verified') for r in reports)))

if __name__=='__main__':
    sys.exit(main(sys.argv[1:]))
