"""Local-only B02 ledger and content index."""
import json, hashlib, os, stat, time
from collections import Counter,defaultdict
from pathlib import Path
from windows import pinned,opened,safe_stat,process_status

def stamp():
    return time.strftime('%Y-%m-%dT%H:%M:%S%z')

def put(path,data):
    with path.open('x',encoding='utf8') as f:
        json.dump(data,f,ensure_ascii=False,indent=2)
        f.flush()
        os.fsync(f.fileno())

def read(path):
    with opened(path):
        safe_stat(path)
        return json.loads(path.read_text('utf8'))

def digest(path):
    with opened(path,share=1):
        before=safe_stat(path)
        with path.open('rb') as f:
            value=hashlib.file_digest(f,'sha256').hexdigest()
        after=safe_stat(path)
        if any(getattr(before,k)!=getattr(after,k) for k in ('st_dev','st_ino','st_size','st_mtime_ns','st_birthtime_ns')):
            raise ValueError('changed during hashing')
        return value

def files(folder):
    for path in folder.iterdir():
        with opened(path):
            s=safe_stat(path)
            if stat.S_ISDIR(s.st_mode):
                yield from files(path)
            else:
                yield path,s

def inventory(run,hashes=False):
    data={}
    for path,s in files(run):
        rel=path.relative_to(run).as_posix()
        if hashes and rel in ('index.json','seal.json','report.json','cleanup.jsonl','plan.json','receipt.json'):
            continue
        data[rel]={'bytes':s.st_size}
        if hashes:
            data[rel]['sha256']=digest(path)
    return data

def consistency(meta,suites,attempts,errors):
    issues=[]
    if errors:
        issues.append('global reporter error')
    if not attempts:
        issues.append('no registered attempts')
    if len(suites)!=1:
        return issues+['missing or duplicate suite result']
    suite=suites[0]
    status=suite.get('status')
    if status not in ('passed','failed'):
        issues.append('unknown or interrupted suite')
    elif meta.get('exit')!=int(status=='failed'):
        issues.append('process exit disagrees with suite status')
    if Counter(suite.get('attempts',[]))!=Counter(a['id'] for a in attempts):
        issues.append('reporter attempt roster mismatch')
    groups=defaultdict(list)
    for a in attempts:
        start=a['start']
        if start:
            groups[start['test'],start['repeat']].append(a)
    if Counter(map(tuple,suite.get('tests',[])))!=Counter(groups.keys()):
        issues.append('planned test roster mismatch')
    unexpected=False
    for group in groups.values():
        group.sort(key=lambda a:a['start']['retry'])
        if [a['start']['retry'] for a in group]!=list(range(len(group))):
            issues.append('incomplete retry sequence')
        for a in group:
            end=a['end']
            result=end.get('status')
            expected=end.get('expected')
            if expected not in ('passed','failed','skipped') or (result=='passed' and end.get('errors')):
                issues.append('invalid attempt outcome: '+a['id'])
            if a is group[-1]:
                unexpected |= result!=expected
    if status=='failed' and not unexpected and not errors:
        issues.append('failed suite without unexpected final outcome')
    if status=='passed' and unexpected:
        issues.append('passed suite with unexpected final outcome')
    return issues


def associate(run,summary,index):
    # Never open, resolve or stat a reported path. Match only against the
    # inventory already obtained by the handle-pinned, non-following walk.
    outputs=defaultdict(set)
    for name in index:
        parts=name.split('/')
        if parts[0]=='out' and len(parts)>=3:
            outputs[parts[1]].add(name)
    owners=defaultdict(set)
    logs=defaultdict(set)
    for a in summary['attempts']:
        a['associationIssues']=[]
        for raw in a['outputs']:
            p=Path(raw)
            if (not isinstance(raw,str) or str(p)!=raw or len(p.parts)!=2 or
                p.parts[0]!='out' or p.name=='..' or os.path.isreserved(p.name)):
                a['associationIssues'].append('unsafe output claim')
                continue
            owners[p.name.casefold()].add(a['id'])
        for event in a['launches']:
            logs[event['launch']].add(a['id'])

    assigned=set()
    for a in summary['attempts']:
        issues=a['associationIssues']
        owned=set()
        if len(a['outputs'])!=1 or not a['workerMatch']:
            if a['end'].get('status')!='skipped':
                issues.append('missing, inconsistent or ambiguous output registration')
        else:
            name=Path(a['outputs'][0]).name
            if owners[name.casefold()]=={a['id']} and not issues:
                owned.update(outputs.get(name,()))
            else:
                issues.append('unverified or shared output')
        lookup={str(run/p):p for p in owned}
        a['attachmentFiles']=[]
        a['attachmentKinds']=[]
        for attachment in a['end'].get('attachments',[]):
            raw=attachment.get('path')
            if raw is None:
                if 'inlineBase64' not in attachment:
                    issues.append('attachment without a file path or inline data')
                continue
            matched=lookup.get(raw.replace('/','\\')) if isinstance(raw,str) else None
            if not matched:
                issues.append('attachment outside verified output or absent from inventory')
            else:
                a['attachmentFiles'].append(matched)
                if attachment.get('name')=='trace':
                    a['attachmentKinds'].append('trace')
                if attachment.get('contentType','').startswith('image/'):
                    a['attachmentKinds'].append('screenshot')
        assigned.update(owned)
        owned.update(e['record'] for e in a['records'])
        for e in a['launches']:
            name='ledger/'+e['launch']+'.jsonl'
            if len(logs[e['launch']])!=1:
                issues.append('shared launch id')
            elif name in index:
                owned.add(name)
        a['files']=sorted(owned)
        if issues:
            a['protected'].append('unverified evidence ownership')
            summary['issues'].append(a['id']+': '+', '.join(issues))
    summary['unassignedFiles']=sorted(set().union(*outputs.values())-assigned)
    if summary['unassignedFiles']:
        summary['issues'].append('unassigned attempt files retained')
    summary['interrupted']=bool(summary['issues'])


def summarize(folder,meta):
    by_id=defaultdict(list)
    suite=[]
    errors=[]
    for p in sorted((folder/'ledger').glob('*.json')):
        entry=read(p)
        entry['record']='ledger/'+p.name
        if entry['run']!=meta['run']:
            raise ValueError('run mismatch')
        if entry['kind']=='suite':
            suite.append(entry)
        elif entry['kind']=='error':
            errors.append(entry)
        else:
            by_id[entry['attempt']].append(entry)
    issues=[]
    attempts=[]
    for key,events in by_id.items():
        kinds=defaultdict(list)
        for event in events:
            kinds[event['kind']].append(event)
        end=kinds['end'][0] if kinds['end'] else {}
        start=kinds['begin'][0] if kinds['begin'] else {}
        result=end.get('status','unknown')
        messages=json.dumps(end.get('errors',[]))
        worker_match=all(e.get('worker')==start.get('worker') for e in events)
        if len(kinds['begin'])!=1 or len(kinds['end'])!=1 or not worker_match:
            issues.append('missing, duplicate or mismatched attempt records: '+key)
        if result not in ('passed','failed','timedOut','skipped'):
            issues.append('incomplete attempt: '+key)
        if 'worker process exited' in messages.lower() or 'worker process crashed' in messages.lower():
            issues.append('worker crash: '+key)
        if start:
            raw=json.dumps([meta['run'],start['test'],start['retry'],start['repeat']],separators=(',',':'))
            if hashlib.sha256(raw.encode()).hexdigest()!=key or any(
                start[k]!=end.get(k) for k in ('test','retry','repeat','worker','parallel','location')):
                worker_match=False
                issues.append('attempt identity mismatch: '+key)
        launches=kinds['launch']
        profiles=sorted({e['profile'] for e in launches})
        paths=[e['output'] for e in launches+kinds['output']]
        if not kinds['output'] and result=='passed':
            issues.append('missing output registration: '+key)
        reasons=[]
        if result!='passed' or end.get('expected')!='passed' or end.get('errors'):
            reasons.append('failed or uncertain attempt; cache relevance unknown')
        if any(e['direct'] for e in launches):
            reasons.append('direct Electron database harness')
        if kinds['crash'] or any(e['code']!=0 or e['signal'] for e in kinds['exit']):
            reasons.append('abnormal Electron exit')
        for kind in ['claim','opened','exit']:
            if Counter(e['launch'] for e in launches)!=Counter(e['launch'] for e in kinds[kind]):
                reasons.append('missing '+kind+' or launch failed')
        for launch in launches:
            related=[e for e in events if e.get('launch')==launch['launch']]
            if any(e['profile']!=launch['profile'] for e in related) or len({
                e['pid'] for e in related if 'pid' in e})!=1:
                reasons.append('profile or process mismatch')
        if result=='passed' and launches and not any(e['direct'] for e in launches) and any(
            reason.startswith(('missing ','profile or process mismatch')) for reason in reasons):
            issues.append('incomplete launch records: '+key)
        if not launches:
            reasons.append('no managed launch')
        attempts.append(dict(workerMatch=worker_match,records=[{'record':e['record']} for e in events],id=key,start=start,end=end,profiles=profiles,outputs=sorted(set(paths)),
             launches=launches,claims=kinds['claim'],opened=kinds['opened'],exits=kinds['exit'],protected=reasons))
    issues.extend(consistency(meta,suite,attempts,errors))
    return dict(attempts=attempts,errors=errors,suite=suite,issues=issues,interrupted=bool(issues))

def seal(run,meta):
    with pinned(run/'ledger'):
        summary=summarize(run,meta)
    index=inventory(run,True)
    associate(run,summary,index)
    counts=Counter()
    evidence=set()
    for a in summary['attempts']:
        end=a['end']
        counts[end.get('status','unknown')]+=1
        counts['retries']+=int(end.get('retry',0)>0)
        artifacts=a['files']
        if a['protected']:
            evidence.update(artifacts)
            evidence.update(index.keys() & {'run.json','finished.json','playwright.log'})
        a['missing']={}
        a['inputSource']=a['start'].get('location','worker did not start')
        for kind,suffix,why in [('trace',('.zip',),'no trace emitted or process ended before flush'),
            ('screenshot',('.png','.jpg'),'Electron window closed or capture unavailable'),
            ('video',('.webm','.mp4'),'not requested by this test'),
            ('database',('.sqlite','.db'),'no database created or launch incomplete'),
            ('diagnostics',('.jsonl',),'no instrumented window or output')]:
            if kind not in a['attachmentKinds'] and not any(p.lower().endswith(suffix) for p in artifacts):
                a['missing'][kind]=why
    if summary['interrupted']:
        evidence.update(index)
    payload=dict(meta=meta,files=index,counts=counts,protectedFiles=len(evidence),
                 protectedBytes=sum(index[p]['bytes'] for p in evidence),**summary)
    put(run/'index.json',payload)
    put(run/'seal.json',{'run':run.name,'digest':digest(run/'index.json')})
    return payload

def verify(run,deleted=()):
    seal=read(run/'seal.json')
    if seal['run']!=run.name or digest(run/'index.json')!=seal['digest']:
        raise ValueError('index damaged')
    data=read(run/'index.json')
    expected={k:v for k,v in data['files'].items() if k not in deleted}
    if data['meta']['run']!=run.name or inventory(run,True)!=expected:
        raise ValueError('evidence inventory mismatch')
    return data

def interrupted(run):
    summary=dict(path=str(run),run=run.name,state='protected',recommendation='Read only. Owner approval required.',
                 processes={},files=0,bytes=0,databases=[],possibleEvidence=[],reasons=[])
    try:
        for p,s in files(run):
            name=p.relative_to(run).as_posix()
            summary['files']+=1
            summary['bytes']+=s.st_size
            if any(ext in p.name.lower() for ext in ['.sqlite','.db','-wal','-shm','journal']):
                summary['databases'].append(name)
            if p.suffix in ('.zip','.log','.jsonl','.png','.webm','.md'):
                summary['possibleEvidence'].append(name)
            if name=='run.json' or (name.startswith('ledger/') and p.suffix=='.json'):
                rec=read(p)
                if rec.get('pid'):
                    summary['processes'][rec['pid']]=process_status(rec['pid'])
        summary['reasons'].append('missing completion or interrupted run/cleanup; unobserved children unknown')
    except Exception as exc:
        summary['reasons'].append(str(exc))
    return summary
