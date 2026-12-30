"""One-shot disposal of empty v9 JS/Wasm indexes. No directory removal."""
import ctypes as c
from ctypes import wintypes as w
from contextlib import ExitStack,contextmanager
from collections import Counter
from pathlib import Path
import hashlib,json,os,re,shutil,time,zlib
from windows import api,check,info,opened,pinned
from evidence import put,verify,digest,read

ROOT=Path.home()/'DayFlowTestRuns'
HEADER=bytes.fromhex('305c72a71b6dfbfc09000000000000000000000000000000')
BODY=bytes.fromhex('6f79207265746e65090000000000000000000000000000000000000001000000')
TREE={'Code Cache':{'electron-preload','js','wasm'},'Code Cache/electron-preload':set()}
TARGETS={}
for kind in ('js','wasm'):
    prefix='Code Cache/'+kind+'/'
    TREE[prefix[:-1]]={'index','index-dir'}
    TREE[prefix+'index-dir']={'the-real-index'}
    TARGETS[prefix+'index']=24
    TARGETS[prefix+'index-dir/the-real-index']=48

read_bytes=api('ReadFile',w.BOOL,w.HANDLE,w.LPVOID,w.DWORD,w.LPVOID,w.LPVOID)
get_ex=api('GetFileInformationByHandleEx',w.BOOL,w.HANDLE,c.c_int,w.LPVOID,w.DWORD)
set_info=api('SetFileInformationByHandle',w.BOOL,w.HANDLE,c.c_int,w.LPVOID,w.DWORD)

def require(ok,reason):
    if not ok:
        raise ValueError(reason)

def identity(i):
    ticks=i.created.dwHighDateTime<<32 | i.created.dwLowDateTime
    return [str(i.volume),str(i.hi<<32 | i.lo),str((ticks-116444736000000000)*100)]

def fingerprint(i):
    return [*identity(i),i.modified.dwHighDateTime,i.modified.dwLowDateTime,i.attrs]

def inspect(h,size):
    i=info(h)
    require(i.links==1 and not i.high and i.low==size and i.attrs==32,'file attributes or links')
    streams=c.create_string_buffer(4096)
    check(get_ex(h,7,streams,len(streams)))  # FileStreamInfo
    require(streams.raw[:8]==bytes.fromhex('000000000e000000') and
            streams.raw[24:38]=='::$DATA'.encode('utf-16-le'),'unexpected stream')
    buf=c.create_string_buffer(size)
    n=w.DWORD()
    check(read_bytes(h,buf,size,c.byref(n),None))
    b=buf.raw
    require(n.value==size and (b==HEADER if size==24 else (
        b[:4]==b'(\0\0\0' and b[8:40]==BODY and
        int.from_bytes(b[4:8],'little')==zlib.crc32(b[8:]))),'not an empty Chromium v9 index')
    return dict(identity=fingerprint(i),bytes=size,sha256=hashlib.sha256(b).hexdigest())

def relative(raw):
    p=Path(raw)
    require(len(p.parts)==3 and p.parts[0]=='out' and str(p)==raw and
            all(not os.path.isreserved(s) and s not in ('.','..') and '~' not in s
                for s in p.parts),'invalid profile path')
    return p

@contextmanager
def capture(run,raw,owner,index,exclusive=False):
    profile=run/relative(raw)
    with ExitStack() as stack:
        stack.enter_context(pinned(profile))
        _,i=stack.enter_context(opened(profile))
        require(identity(i)==owner,'profile replaced')
        dirs={}
        for sub,names in TREE.items():
            path=profile/sub
            _,i=stack.enter_context(opened(path))
            require(i.attrs & 16 and set(os.listdir(path))==names,'unexpected cache layout')
            dirs[sub]=fingerprint(i)
        handles={}
        files={}
        for sub,size in TARGETS.items():
            path=profile/sub
            h,_=stack.enter_context(opened(path,0x80010000 if exclusive else 0x80000000,0 if exclusive else 1))
            rel=path.relative_to(run).as_posix()
            record=inspect(h,size)
            require(index.get(rel)==dict(bytes=size,sha256=record['sha256']),'content changed')
            handles[rel]=h
            files[rel]=record
        yield dict(profile=raw,owner=owner,dirs=dirs,files=files),handles

def plans(run,data,skips):
    owners=Counter(p.casefold() for a in data['attempts'] for p in a['profiles'])
    result=[]
    for a in data['attempts']:
        for raw in a['profiles'] or [None]:
            try:
                require(not a['protected'],'; '.join(a['protected']))
                require(a['end']['status']==a['end']['expected']=='passed','unexpected outcome')
                require(raw and owners[raw.casefold()]==1,'shared profile')
                p=relative(raw)
                require(all(e['output']==str(p.parent) for e in a['launches'] if e['profile']==raw),'wrong output')
                claims=[e for e in a['claims'] if e['profile']==raw]
                require(sum(e['fresh'] for e in claims)==1,'preexisting or replaced')
                owner=claims[0]['identity']
                require(all(e['identity']==owner for e in claims+a['opened'] if e['profile']==raw),'ownership changed')
                with capture(run,raw,owner,data['files']) as (snapshot,_):
                    result.append(dict(attempt=a['id'],snapshot=snapshot))
            except (OSError,ValueError) as exc:
                skips.append(dict(attempt=a['id'],profile=raw,reason=str(exc)))
    return result

def dispose(run,plan,index,job):
    expected=plan['snapshot']
    with capture(run,expected['profile'],expected['owner'],index,True) as (actual,handles):
        require(actual==expected,'changed after planning')
        require(not job.count(),'active descendants')
        marked=[]
        try:
            for name,h in handles.items():
                i=info(h)
                require(i.links==1 and fingerprint(i)==actual['files'][name]['identity'],'file changed')
                check(set_info(h,4,c.byref(w.BOOL(True)),4))  # FileDispositionInfo
                marked.append(h)
        except BaseException:
            for h in marked:
                check(set_info(h,4,c.byref(w.BOOL(False)),4))
            raise

def cleanup(run,data,job,report):
    start=time.monotonic()
    require(run.parent==ROOT and re.fullmatch('[0-9a-f]{32}',run.name) and
            run.name==data['meta']['run'] and not job.count(),'unauthorized run')
    free=shutil.disk_usage(run).free
    require(not data['interrupted'] and not data['issues'] and not data['meta']['active'],'incomplete')
    items=plans(run,data,report['skips'])
    put(run/'plan.json',items)
    report['candidates']=sum(len(i['snapshot']['files']) for i in items)
    report['candidateBytes']=sum(f['bytes'] for i in items for f in i['snapshot']['files'].values())
    report['indexedBytes']=sum(f['bytes'] for f in data['files'].values())
    report['cacheBytesBefore']=sum(f['bytes'] for p,f in data['files'].items() if '/Code Cache/' in p)
    require(read(run/'plan.json')==items and verify(run)==data,'incorrect plan or evidence')
    with (run/'cleanup.jsonl').open('x',encoding='utf8') as log:
        def journal(action,item):
            print(json.dumps([action,item['attempt'],item['snapshot']['profile']]),file=log,flush=True)
            os.fsync(log.fileno())
        if not data['meta']['dry']:
            for item in items:
                journal('begin',item)
                dispose(run,item,data['files'],job)
                for name,f in item['snapshot']['files'].items():
                    report['deleted'].append(name)
                    report['logicalBytes']+=f['bytes']
                journal('done',item)
    verify(run,report['deleted'])
    report.update(state='complete',cacheBytesAfter=report['cacheBytesBefore']-report['logicalBytes'],
                  freeDelta=shutil.disk_usage(run).free-free,cleanupSeconds=round(time.monotonic()-start,3))

def receipt(run):
    return {name:digest(run/name) for name in ['index.json','seal.json','plan.json','cleanup.jsonl','report.json']}

def check_report(run,report):
    require(read(run/'receipt.json')==receipt(run),'receipt mismatch')
    items=read(run/'plan.json')
    expected=[]
    for item in items:
        s=item['snapshot']
        paths=[(relative(s['profile'])/sub).as_posix() for sub in TARGETS]
        require(paths==list(s['files']),'invalid targets')
        expected.extend(paths)
    require(report['deleted']==([] if report['dry'] else expected),'invalid deletion list')
    return verify(run,report['deleted'])
