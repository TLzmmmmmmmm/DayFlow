"""Managed Playwright execution. Only the live supervisor can authorize B01."""
from pathlib import Path
import json,os,sys,subprocess,uuid,shutil,time,platform,traceback
from windows import Job,pinned,safe_stat
from evidence import stamp,put,read,seal,verify,interrupted

ROOT=Path.home()/'DayFlowTestRuns'
REPO=Path(__file__).resolve().parents[2]

def emit(data):
    print(json.dumps(data,ensure_ascii=False),flush=True)

def audit(action,only=None):
    reports=[]
    if not ROOT.exists():
        return reports
    with pinned(ROOT):
        for run in ROOT.iterdir():
            if only and run.name!=only:
                continue
            try:
                with pinned(run):
                    report=read(run/'report.json')
                    if report['run']!=run.name or report['state'] not in ('complete','protected'):
                        raise ValueError('unknown or incomplete end record')
                    if action=='interrupted':
                        continue
                    if action=='verify':
                        verify(run,report['deleted'])
                        report['verified']=True
                    reports.append(report)
            except Exception as exc:
                try:
                    with pinned(run):
                        report=interrupted(run)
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
    if any(a.startswith(('--output','--config','--reporter','--ui','--debug','--watch','--trace','-c')) for a in args):
        raise ValueError('Managed runs allocate their own fresh output and reporter')
    for item in audit('interrupted'):
        print('Protected prior run',item['run'],item.get('error'))
    if not ROOT.exists():
        with pinned(ROOT.parent):
            ROOT.mkdir(exist_ok=True)
    with pinned(ROOT):
        run=ROOT/uuid.uuid4().hex
        run.mkdir()
        with pinned(run):
            return execute(run,args,dry,probe)

def execute(run,args,dry,probe):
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
        put(run/'finished.json',meta)
        report=dict(run=run.name,runs=1,path=str(run),state='review',testExit=code,
                    candidates=0,deleted=[],deletedDirectories=0,logicalBytes=0,errors=[],skips=[])
        try:
            if meta['active']:
                raise ValueError('active job descendants')
            data=seal(run,meta)
            verify(run)
            counts=data['counts']
            report.update(passed=counts.get('passed',0),failed=sum(counts.get(k,0) for k in ('failed','timedOut')),
                          retries=counts['retries'],interrupted=int(data['interrupted']),
                          protectedFiles=data['protectedFiles'],protectedBytes=data['protectedBytes'])
            if data['interrupted'] or code not in (0,1):
                report['skips'].append('incomplete results or interruption')
            else:
                report['state']='protected'
                report['skips'].append('B02 retention only')
        except Exception as exc:
            traceback.print_exc()
            report['errors'].append(str(exc))
            report['state']='review'
        put(run/'report.json',report)
        emit(report)
        return code
    finally:
        job.close()

def main(argv):
    action,*args=argv or ['scan']
    if action=='_child':
        if sys.stdin.buffer.readline()!=b'go\n':
            return 2
        return subprocess.call(args,stdin=subprocess.DEVNULL)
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
