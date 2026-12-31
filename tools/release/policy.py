"""Report-only policy. No executor, historical mutation or approval switch."""
import gzip,hashlib,json,subprocess,ctypes as c
from ctypes import wintypes as w
from collections import Counter
from pathlib import Path
from audit import REPO,content,require,pinned,opened,put,read,inventory,audit,path_of,dbtype
from windows import api,check
from history import verify,git

RELEASES={
    'v0.1.5-U01':('v0.1.5','c8b73d783c930a896e1d0b447696ae01c9fb1d16',
        '2fb5fb70c953dc001f5e83dba20062ef00e09e32','4aaa6c3e85543f49b0795f5164ce6437e15307e2fbe129bc36b397851c90d8ea'),
    'v0.1.6-release':('v0.1.6','600390cbb01b76ca6ee67016c50c8160f9cc158d',
        '05b44aca3056d3b5502b042d5d1e173e0fb35da8','eb53de9c95a924a63cd016b7183491f508c76b64e6e5ec19cb4a71542282faa4')
}
# Explicit inventory of generated, non-installed test builds. Never infer from a version count.
BUILDS={'b22r1-bd95ba9':'bd95ba988717e037027fd632407927e6a52b774f',
        'b31-6e199c4':'6e199c43eade21a7e5646eb99703dc32d14cc47a',
        'b31r1-93fa084':'93fa084218781dde9c09d1df78f5768a2ac84c10'}
RETAIN='b31r1-93fa084'
TREE_HASH='45f2bb7da1e47b9a1c5e3ab0b8e49dd0e1a8d256936c69a9762ea9ff6d72295c'

def fingerprint(data):
    return hashlib.sha256(json.dumps(data,sort_keys=True).encode()).hexdigest()

def release_proof(records,files):
    results={}
    for label,(tag,snapshot,build,sha) in RELEASES.items():
        evidence=next((r for r in records if r['label']==label),{})
        status=results[label]=dict(tag=tag,snapshot=snapshot,build=build,sha256=sha,ok=False)
        try:
            require(git('rev-parse',tag+'^{commit}').decode().strip()==snapshot,'tag moved')
            git('merge-base','--is-ancestor',build,snapshot)
            log=git('show','HEAD:docs/reports/'+tag+'.md').decode()
            require(sha in log and '部署' in log,'deployment reference absent')
            require(evidence.get('verified')==['primary','mirror'] and not evidence['errors']
                    and evidence['build']==build and evidence['snapshot']==snapshot,'archive identity mismatch')
            require(any(f['root']=='deploy11'+tag[-1] and
                        f.get('sha256')==sha for f in files),'deployment installer absent')
            status.update(ok=True,review=evidence['review'])
        except (ValueError,subprocess.CalledProcessError) as exc:
            status['issue']=str(exc)
    return results

def policy(category,name,sha=None):
    if category=='installer':
        if sha in {x[3] for x in RELEASES.values()}:return 'KEEP'
        return 'REVIEW' if sha else 'BLOCKED'
    if category in ('installed','git','source','recovery','other archive','cleanup records',
                    'deployment','evidence.primary','evidence.mirror','local records'):return 'KEEP'
    if category.startswith('personal.') or category in ('preview.data','preview.app','legacy preview',
            'managed tests','historical tests','test archive','legacy tests','updater','labUpdater') or dbtype(name):
        return 'BLOCKED'
    return 'REVIEW'

def idle():
    # Only the executable locations of DayFlow itself. No command lines, no process control.
    cmd="Get-Process -Name DayFlow -ErrorAction SilentlyContinue | ForEach-Object {if(!$_.Path){throw 'unresolved executable'}; $_.Path}; exit 0"
    try:
        output=subprocess.check_output(['powershell.exe','-NoProfile','-NonInteractive','-Command',cmd],
            stderr=subprocess.DEVNULL,timeout=15,text=True)
        return not any('win-unpacked' in s.lower() for s in output.splitlines())
    except (subprocess.SubprocessError,OSError,UnicodeError):
        return False

def tree(base):
    with pinned(base):
        files,dirs,skips=inventory({'tree':base})
        require(not skips and len(files)==100,'unexpected tree')
        hashes={}
        for f in files:
            name=f['path']
            require(not dbtype(name.lower()) and not f['alias'],'protected content')
            p=base/name
            with pinned(p.parent),opened(p,0x80000000,1) as (h,_):
                stream=c.create_string_buffer(4096)
                check(api('GetFileInformationByHandleEx',w.BOOL,w.HANDLE,c.c_int,w.LPVOID,w.DWORD)(
                    h,7,stream,len(stream)))
                require(stream.raw[:8]==bytes.fromhex('000000000e000000') and
                        stream.raw[24:38]=='::$DATA'.encode('utf-16-le'),'additional stream')
                hashes[name]=content({'tree':base},f)
        require(fingerprint(hashes)==TREE_HASH,'unexpected file inventory')
        expected_dirs={p.as_posix() for name in hashes for p in Path(name).parents}
        require({p for _,p,_,_ in dirs}==expected_dirs,'unrecognized directories')
        again=inventory({'tree':base})
        require(again==(files,dirs,skips),'changed tree')
        return dict(files=files,hashes=hashes,directories=dirs,identity=fingerprint([files,dirs,hashes]))

def eligible(build,known,quiet,verified):
    return bool(verified and quiet and build!=RETAIN and build in BUILDS and
                RETAIN in known and build in known and known[build]['hashes']==known[RETAIN]['hashes'])

def candidate(build,item,locations,retained):
    files=item['files']
    return dict(candidateId=fingerprint([build,item['identity'],retained['identity']]),category='duplicate isolated win-unpacked',
        path=str(locations[build]),files=len(files),logical=sum(f['bytes'] for f in files),
        allocatedEstimate=sum(f['allocation'] for f in files),treeSHA256=TREE_HASH,
        snapshot=item['identity'],retainedSnapshot=retained['identity'],build=BUILDS[build],retained=str(locations[RETAIN]),
        dependency='No observed active unpacked app. Historical test replay may reference the original path.',
        restore='Copy retained 100-file tree into an isolated replay directory and verify every hash.',
        reason='Exact duplicate generated test build with independent verified copy.',
        risk='conditional',manualReview=True,
        beforeApproval='Review shortcuts, replay scripts, locks and ADS. Recheck both inventory identities.')

def archived(catalog,roots,files):
    selected={str(path_of(roots,f)):f for f in files if f['root']=='runs' and not f['alias']
              and (f['path'].count('/')==1 or '/ledger/' in f['path'] or
                   '/out/' in f['path'] and f['path'].count('/')==3)
              and Path(f['path']).suffix.lower() in {'.json','.jsonl','.log','.png','.zip','.md','.txt'}}
    result=Counter()
    for items in catalog.values():
        for item in items:
            f=selected.pop(item.get('source'),None)
            if not f:continue
            try:
                require(content(roots,f)==item['sha256'].lower(),'source changed')
                result['matched']+=1
                result['bytes']+=f['bytes']
            except (ValueError,OSError):
                result['unconfirmed']+=1
    return result

def bind(build,item,data):
    # Compare exact root-relative names and every NTFS field, including directory IDs.
    prefix=f'dist/{build}/win-unpacked'
    base=REPO/prefix
    require(data['roots']['repo']==str(REPO),'wrong repository')
    for skip in data['skips']:
        p=Path(skip['path'])
        require(not (base.is_relative_to(p) or p.is_relative_to(base)),'incomplete build scan')
    expected={(prefix if name=='.' else prefix+'/'+name,v,i) for _,name,v,i in item['directories']}
    dirs=[(p,v,i) for root,p,v,i in data['directories']
          if root=='repo' and (p==prefix or p.startswith(prefix+'/'))]
    require(len(dirs)==len(expected) and set(dirs)==expected,'directory drift')
    actual=[f for f in data['files'] if f['root']=='repo' and f['path'].startswith(prefix+'/')]
    targets={prefix+'/'+f['path']:f for f in item['files']}
    require(len(actual)==len(targets)==len(item['files']) and
            {f['path'] for f in actual}==targets.keys(),'file set drift')
    for f in actual:
        t=targets[f['path']]
        require(f['category']=='unpacked' and not f['alias'] and
                policy(f['category'],f['path'].lower())=='REVIEW','protected file')
        require(all(f[k]==v for k,v in t.items() if k not in ('root','path')) and
                f.get('sha256',item['hashes'][t['path']])==item['hashes'][t['path']],'snapshot drift')
    return {('repo',f['path']):build for f in actual}

def reconcile(proposals,known,groups):
    require(groups.keys()==proposals.keys(),'candidate group mismatch')
    for build,p in proposals.items():
        files=groups[build]
        prefix=f'dist/{build}/win-unpacked/'
        require({(f['root'],f['path'],f['volume'],f['id']) for f in files}==
                {('repo',prefix+t['path'],t['volume'],t['id']) for t in known[build]['files']}
                and len(files)==p['files']==len(known[build]['files'])
                and sum(f['bytes'] for f in files)==p['logical']
                and sum(f['allocation'] for f in files)==p['allocatedEstimate'],'candidate mismatch')

def classify(dest):
    stats=audit(dest,[])
    history=verify(dest,'full')
    with opened(dest/'private.json.gz',share=1),gzip.open(dest/'private.json.gz','rt',encoding='utf8') as stream:
        data=json.load(stream)
    require(fingerprint([data['directories'],data['files'],data['skips']])==stats['snapshotHash'],'inventory mismatch')
    roots={k:Path(v) for k,v in data['roots'].items()}
    files=data['files']
    records=read(dest/'verification.json')
    releases=release_proof(records,files)
    proof=not history['failed'] and all(x['ok'] for x in releases.values())
    builds={key:REPO/'dist'/key/'win-unpacked' for key in BUILDS}
    quiet=idle()
    known={}
    warnings=[]
    membership={}
    matched=archived(read(dest/'catalog.json'),roots,files) if proof else {}
    for key,path in builds.items():
        try:
            require(any(r['build']==BUILDS[key] and not r['errors'] for r in records),'no matching evidence')
            found=tree(path)
            membership.update(bind(key,found,data))
            known[key]=found
        except (ValueError,OSError) as exc:
            warnings.append([key,str(exc)])
    for key in list(known):
        try:
            require(tree(builds[key])==known[key],'build changed, repeat audit')
        except (ValueError,OSError) as exc:
            warnings.append([key,str(exc)])
            del known[key]
    quiet=quiet and idle()
    proposals={k:candidate(k,v,builds,known[RETAIN]) for k,v in known.items() if eligible(k,known,quiet,proof)}
    totals=Counter()
    decisions={}
    groups={}
    for f in files:
        tag=f['category']
        state=policy(tag,f['path'].lower(),f.get('sha256'))
        key=f['root']+'/'+f['path'].split('/')[0]
        build=membership.get((f['root'],f['path']))
        if build in known and state=='REVIEW':
            key='repo/dist/'+build+'/win-unpacked'
            if build in proposals:
                state='CANDIDATE'
                groups.setdefault(build,[]).append(f)
            elif build==RETAIN:state='KEEP'
        value=0 if f['alias'] else f['bytes']
        totals[state]+=value
        group=decisions.setdefault(state+' '+tag+' '+key,Counter())
        group['files']+=1
        group['bytes']+=value
        f['decision']=state
    require(sum(totals.values())==stats['totals']['unique'],'unbalanced accounting')
    reconcile(proposals,known,groups)
    require(totals['CANDIDATE']==sum(p['logical'] for p in proposals.values()),'candidate total mismatch')
    report=dict(snapshot=stats['snapshotHash'],ownerApprovalRequired=True,executionAuthorized=False,
                proof=releases,quiet=quiet,candidates=proposals,decisions=decisions,warnings=warnings,
                skips=data['skips'],builds=known,installers=[dict(f,location=str(path_of(roots,f))) for f in files if f['category']=='installer'])
    put(dest/'candidates.json',report)
    return dict(totals=totals,manifest=history,failed=int(not proof or bool(warnings)),matched=matched,
                candidates=len(proposals),warnings=len(warnings),snapshotHash=stats['snapshotHash'])
