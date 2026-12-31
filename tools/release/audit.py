"""Registered, read-only NTFS inventory. Never opens database files."""
import ctypes as c
from ctypes import wintypes as w
from collections import Counter,defaultdict
import gzip,hashlib,json,os,re,struct,sys
from pathlib import Path

REPO=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(REPO/'tools/workspace'))
from windows import opened,pinned,api
from evidence import digest,read,put

HOME=Path.home()
LOCAL=Path(os.environ['LOCALAPPDATA'])
BASE=HOME/'DayFlowAudits'
ARCH=Path('C:/DayFlowArchive')
PRIMARY=HOME/'DayFlowEvidence'
MIRROR=LOCAL/'DayFlowEvidenceBackup'
RUNS=HOME/'DayFlowTestRuns'
ROOTS=dict(repo=REPO,archive=ARCH,primary=PRIMARY,mirror=MIRROR,runs=RUNS,
           installed=LOCAL/'Programs/dayflow',personal=Path(os.environ['APPDATA'])/'DayFlow',
           preview=HOME/'DayFlowPreview',deploy115=HOME/'DayFlowDeploy115',
           deploy116=HOME/'DayFlowDeploy116',recovery=LOCAL/'DayFlowRecovery',
           lab=Path(os.environ['APPDATA'])/'DayFlow M5 Lab 2d1a4ca',
           updater=LOCAL/'dayflow-updater',labUpdater=LOCAL/'dayflow-m5-lab-2d1a4ca-updater')
# FileIdBothDirectoryInfo, preserving both EndOfFile and AllocationSize.
query=api('GetFileInformationByHandleEx',w.BOOL,w.HANDLE,c.c_int,w.LPVOID,w.DWORD)

def require(ok,reason):
    if not ok:
        raise ValueError(reason)

def registered():
    roots=ROOTS.copy()
    temp=LOCAL/'Temp'
    with pinned(temp):
        for name in os.listdir(temp):
            if re.fullmatch(r'dayflow-(?:dialog|final|html|M[1-4]|official|R05|r4-task-probe|Replay|review|scale|tasks-status|U01-check|verify)-[\w-]+',name,re.I):
                roots['temp-'+name]=temp/name
    return roots

def entries(handle):
    buf=c.create_string_buffer(65536)
    result={}
    kind=11  # FileIdBothDirectoryRestartInfo
    while query(handle,kind,buf,len(buf)):
        kind=10
        raw=buf.raw
        n=0
        while True:
            offset=struct.unpack_from('<I',raw,n)[0]
            created,_,modified,changed,size,allocated,attrs,length=struct.unpack_from('<6QII',raw,n+8)
            fid=struct.unpack_from('<Q',raw,n+96)[0]
            name=raw[n+104:n+104+length].decode('utf-16-le')
            if name not in ('.','..'):
                result[name]=(fid,created,modified,changed,size,allocated,attrs)
            if not offset:
                break
            n+=offset
    if c.get_last_error()!=18:
        raise c.WinError(c.get_last_error())
    return result

def inventory(roots):
    files=[]
    dirs=[]
    skips=[]
    seen=set()
    seen_files=set()
    def skip(path,why):
        skips.append(dict(path=str(path),reason=str(why)))
    def visit(key,base,path,parent=None,identity=None):
        try:
            with opened(path,1) as (handle,info):
                vid=info.volume
                fid=info.hi<<32|info.lo
                require(info.attrs&16 and vid and fid,'invalid directory')
                require(parent is None or (vid==parent and fid==identity),'volume or directory changed')
                if (vid,fid) in seen:
                    skip(path,'duplicate directory reference')
                    return
                seen.add((vid,fid))
                before=entries(handle)
                dirs.append((key,path.relative_to(base).as_posix(),vid,fid))
                after=entries(handle)
                for name in sorted(before.keys()|after.keys()):
                    child=path/name
                    if before.get(name)!=after.get(name):
                        skip(child,'changed during enumeration')
                        continue
                    obj,birth,mtime,change,size,alloc,attrs=before[name]
                    if attrs&1024 or not obj or os.path.isreserved(name):
                        skip(child,'reparse, unknown identity or reserved name')
                    elif attrs&16:
                        visit(key,base,child,vid,obj)
                    else:
                        ref=(vid,obj)
                        files.append(dict(root=key,path=child.relative_to(base).as_posix(),volume=vid,id=obj,
                            birth=birth,modified=mtime,change=change,bytes=size,allocation=alloc,
                            alias=ref in seen_files))
                        seen_files.add(ref)
        except (ValueError,OSError) as exc:
            skip(path,exc)
    for key,base in sorted(roots.items(),key=lambda item:(len(item[1].parts),item[0])):
        try:
            with pinned(base):
                visit(key,base,base)
        except (ValueError,OSError) as exc:
            skip(base,exc)
    return files,dirs,skips

def path_of(roots,f):
    return roots[f['root']]/f['path']

def content(roots,f):
    # Only call for controlled public build artifacts, never arbitrary payloads.
    p=path_of(roots,f)
    with pinned(p.parent),opened(p,share=1) as (_,i):
        require((i.volume,i.hi<<32|i.lo,i.high<<32|i.low,i.modified.dwHighDateTime<<32|i.modified.dwLowDateTime)
                ==(f['volume'],f['id'],f['bytes'],f['modified']),'identity changed')
        require(i.links==1,'multiple links')
        return digest(p)

def dbtype(name):
    if name.endswith(('-wal','-shm','-journal','.journal')):return 'sidecar'
    if name.endswith(('.sqlite','.sqlite3','.db')):return 'database'

def kind(rel):
    parts=rel.lower().split('/')
    name=parts[-1]
    if any('gpu' in x or 'shadercache' in x or x.startswith('dawn') for x in parts[:-1]):return 'GPU'
    if 'code cache' in parts:return 'code'
    if 'cache' in parts or 'cache_storage' in parts:return 'network cache'
    if dbtype(name):return dbtype(name)
    if name.endswith('.zip'):return 'trace'
    if name.endswith(('.png','.jpg','.webm')):return 'capture'
    if name.endswith(('.log','.jsonl','.md','.txt')):return 'logs'
    if len(parts)==1 or parts[0]=='ledger':return 'records'
    return 'other'

def category(root,rel):
    parts=rel.lower().split('/')
    first,name=parts[0],parts[-1]
    if root=='personal':
        if name=='dayflow.sqlite':return 'personal.legacy'
        return 'personal.'+(dbtype(name) or kind(rel))
    if root=='installed':return 'installed'
    if root=='updater' and name=='installer.exe':return 'installer'
    if root=='preview':return 'preview.data' if 'userdata' in parts else 'preview.app'
    if root in ('primary','mirror'):
        if name.startswith('dayflow-') and name.endswith('.zip') and re.fullmatch(r'm[345]|v0\.1\.\d+',first):
            return 'evidence.'+root
        if '-verify-' in first:return 'restored evidence'
        return 'historical tests'
    if root=='runs':return 'managed tests'
    if root.startswith('temp-') or root in ('lab','labUpdater'):return 'legacy tests'
    if re.fullmatch(r'dayflow setup .+\.exe',name):return 'installer'
    if root=='repo':
        if len(parts)>=4 and first=='dist' and parts[2]=='win-unpacked':return 'unpacked'
        return {'.git':'git','node_modules':'dependencies','out':'build','release':'builder',
                'dist':'builder','test-results':'test compile','dayflowevidence':'local records'}.get(first,'source')
    if root=='archive':
        return {'historicaltests':'test archive','cleanupreports':'cleanup records',
                'batch3a':'cleanup records','batch3b-4':'cleanup records','legacypreview':'legacy preview',
                'deployment':'deployment','recovery':'recovery','testdatabases':'recovery',
                'releases':'historical releases'}.get(first,'other archive')
    return 'deployment' if root.startswith('deploy') else root

def run_states(names):
    states={}
    for rid in names:
        row=states[rid]=dict(state='unknown',profiles={})
        if not re.fullmatch('[a-f0-9]{32}',rid):continue
        try:
            folder=RUNS/rid
            with pinned(folder):
                report=read(folder/'report.json')
                require(report['run']==rid,'wrong run')
                row['state']='interrupted'
                if report['state']!='complete':continue
                receipt=read(folder/'receipt.json')
                for name in ('report.json','index.json'):
                    require(digest(folder/name)==receipt[name],'unverified record')
                data=read(folder/'index.json')
                require(data['meta']['run']==rid,'index mismatch')
                row.update(state='complete',source=data['meta']['source'],commit=data['meta']['commit'],
                           attempts=len(data['attempts']),deleted=report['logicalBytes'])
                for a in data['attempts']:
                    for p in a['profiles']:
                        row['profiles'][Path(p).as_posix()]=dict(result=a['end']['status'],
                            retry=a['end']['retry'],protected=bool(a['protected']),size=0)
        except (OSError,KeyError,ValueError,TypeError) as e:
            row['reason']=str(e)
    return states

def summary(files,dirs,skips):
    totals=Counter()
    buckets=defaultdict(Counter)
    runs=run_states({p.split('/')[0] for k,p,_,_ in dirs if k=='runs' and p!='.'})
    for f in files:
        key,rel=f['root'],f['path']
        cat=f['category']=category(key,rel)
        b=f['bytes']
        totals['files']+=1
        totals['logical']+=b
        if f['alias']:
            totals['aliases']+=1
            continue
        totals['unique']+=b
        totals['allocation']+=f['allocation']
        for field,label in [('categories',cat),('roots',key),('directories',key+'/'+rel.split('/')[0] if '/' in rel else key)]:
            buckets[field][label]+=b
        if key=='runs' and '/' in rel:
            rid,tail=rel.split('/',1)
            r=runs[rid]
            r['bytes']=r.get('bytes',0)+b
            k=kind(tail)
            r.setdefault('kinds',Counter())[k]+=b
            buckets['testKinds'][k]+=b
            profile=r['profiles'].get('/'.join(tail.split('/')[:3]))
            state=r['state']
            if profile:
                profile['size']+=b
                state='retry' if profile['retry'] else profile['result']
                if k in ('logs','records','capture','trace'):
                    buckets['testKinds'][k]-=b
                    buckets['testKinds']['other']+=b
            buckets['testStates'][state]+=b
        elif cat in ('historical tests','test archive','legacy tests'):
            buckets['historicalKinds']['archive' if key=='archive' and rel.count('/')==1 else kind(rel)]+=b
    profiles=defaultdict(list)
    samples=[]
    for r in runs.values():
        for p in r['profiles'].values():
            if p['size']:profiles[p['result']].append(p['size'])
        if r.get('attempts') in (283,148) and r.get('state')=='complete':
            samples.append({k:v for k,v in r.items() if k!='profiles'})
    totals.update(directories=len(dirs),skips=len(skips))
    return dict(totals=totals,**buckets,samples=samples,profiles={k:[len(v),sum(v)] for k,v in profiles.items()}),runs

def forecast(samples):
    complete=[v for v in samples if (v['source'],v['attempts']) in [('source',283),('packaged',148)]]
    means={}
    for label in ('source','packaged'):
        values=[s['bytes'] for s in complete if s['source']==label]
        if values:means[label]=sum(values)/len(values)
    return dict(means=means,paired={n:round(n*sum(means.values())) for n in (10,50,100)} if len(means)==2 else None)

def audit(dest,keys):
    roots=registered()
    if keys:roots={k:roots[k] for k in keys}
    files,dirs,skips=inventory(roots)
    results,runs=summary(files,dirs,skips)
    groups=defaultdict(list)
    for f in files:
        if f['category']=='installer' or (f['category']=='unpacked' and Path(f['path']).name in ('DayFlow.exe','app.asar')):
            try:
                f['sha256']=content(roots,f)
                groups[f['sha256']].append(str(path_of(roots,f)))
            except (OSError,ValueError) as exc:
                skips.append(dict(path=str(path_of(roots,f)),reason=str(exc)))
    results['totals']['skips']=len(skips)
    results['forecast']=forecast(results['samples'])
    results['categoryFiles']=Counter(f['category'] for f in files if not f['alias'])
    results['categoryAllocation']=dict.fromkeys(results['categories'],0)
    for f in files:
        if not f['alias']:results['categoryAllocation'][f['category']]+=f['allocation']
    results['snapshotHash']=hashlib.sha256(json.dumps([dirs,files,skips],sort_keys=True).encode()).hexdigest()
    results['hardLinkReferences']=results['totals'].get('aliases',0)
    results['directoryReferences']=sum(s['reason']=='duplicate directory reference' for s in skips)
    with gzip.open(dest/'private.json.gz','xt',encoding='utf8',compresslevel=2) as stream:
        json.dump(dict(roots={k:str(v) for k,v in roots.items()},runs=runs,files=files,
            directories=dirs,skips=skips,duplicates={k:v for k,v in groups.items() if len(v)>1}),stream)
    # Suppress per-user directory names, random IDs, detailed file events and paths.
    public={k:v for k,v in results.items() if k not in ('directories','roots')}
    put(dest/'sizes.json',results)
    return public
