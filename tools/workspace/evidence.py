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
    incomplete=len(suite)!=1 or suite[0]['status'] not in ('passed','failed') or bool(errors) or not by_id
    attempts=[]
    for key,events in by_id.items():
        kinds=defaultdict(list)
        for event in events:
            kinds[event['kind']].append(event)
        end=kinds['end'][0] if kinds['end'] else {}
        start=kinds['begin'][0] if kinds['begin'] else {}
        result=end.get('status','unknown')
        messages=json.dumps(end.get('errors',[]))
        if (len(kinds['begin'])!=1 or len(kinds['end'])!=1 or result not in ('passed','failed','timedOut')
            or ('worker process exited' in messages.lower() or 'worker process crashed' in messages.lower()) or any(e['worker']!=start.get('worker') for e in events)):
            incomplete=True
        if start:
            raw=json.dumps([meta['run'],start['test'],start['retry'],start['repeat']],separators=(',',':'))
            if hashlib.sha256(raw.encode()).hexdigest()!=key or any(
                start[k]!=end.get(k) for k in ('test','retry','repeat','worker','parallel','location')):
                incomplete=True
        launches=kinds['launch']
        profiles=sorted({e['profile'] for e in launches})
        paths=[e['output'] for e in launches]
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
        if not launches:
            reasons.append('no managed launch')
        attempts.append(dict(records=[{'record':e['record']} for e in events],id=key,start=start,end=end,profiles=profiles,outputs=sorted(set(paths)),
             launches=launches,claims=kinds['claim'],opened=kinds['opened'],exits=kinds['exit'],protected=reasons))
    return dict(attempts=attempts,errors=errors,suite=suite,interrupted=bool(incomplete))

def seal(run,meta):
    with pinned(run/'ledger'):
        summary=summarize(run,meta)
    index=inventory(run,True)
    counts=Counter()
    evidence=set()
    for a in summary['attempts']:
        end=a['end']
        counts[end.get('status','unknown')]+=1
        counts['retries']+=int(end.get('retry',0)>0)
        locations=[p.replace('\\','/')+'/' for p in a['outputs']]
        locations.extend(e['record'] for e in a['records'])
        locations.extend('ledger/'+e['launch']+'.jsonl' for e in a['launches'])
        artifacts=[p for p in index if p.startswith(tuple(locations))]
        a['files']=artifacts
        if a['protected']:
            evidence.update(artifacts)
            evidence.update(['run.json','finished.json','playwright.log'])
        a['missing']={}
        a['inputSource']=a['start'].get('location','worker did not start')
        for kind,suffix,why in [('trace',('.zip',),'no trace emitted or process ended before flush'),
            ('screenshot',('.png','.jpg'),'Electron window closed or capture unavailable'),
            ('video',('.webm','.mp4'),'not requested by this test'),
            ('database',('.sqlite','.db'),'no database created or launch incomplete'),
            ('diagnostics',('.jsonl',),'no instrumented window or output')]:
            if not any(p.endswith(suffix) for p in artifacts):
                a['missing'][kind]=why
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
