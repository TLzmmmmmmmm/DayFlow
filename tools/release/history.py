"""Bounded, read-only Manifest verification and isolated sample restoration."""
from audit import ARCH,REPO,PRIMARY,MIRROR,require,pinned,opened,put
import hashlib,json,os,re,stat,subprocess,zipfile
from pathlib import Path


MANIFEST='docs/acceptance/evidence-manifest.json'
BASELINE='01c602d4fc5744528e10be56f74e390bbfb19090'
MB=1<<20

def unique(pairs):
    result=dict(pairs)
    require(len(pairs)==len(result),'duplicate JSON key')
    return result

def parse(b):
    return json.loads(b.decode('utf-8-sig'),object_pairs_hook=unique)

def git(*args):
    return subprocess.check_output(['git','--no-replace-objects','-C',str(REPO),*args],stderr=subprocess.DEVNULL)

def valid(path):
    require(isinstance(path,str) and 0<len(path)<=1024 and ':' not in path and '\\' not in path and '\0' not in path
            and all(x not in ('','.','..') and not os.path.isreserved(x) and len(x)<=255
                    for x in path.split('/')),'unsafe path')
    return path

def record(a):
    label=a['milestone']
    path=valid(a['archiveLocation'])
    require(path.split('/')[-1]==a['archiveFilename'] and path.endswith('.zip'),'filename mismatch')
    require(re.fullmatch(r'M[345]|v0\.1\.\d+(?:-(?:R\d+|U\d+|release))?|Phase B-\d+(?:\.\d+)?(?:-R\d+)?',label),
            'unknown revision')
    if label.startswith('v'):
        require(path.startswith(label.split('-')[0]+'/DayFlow-'+label+'-'),'wrong version')
    elif label.startswith('M'):
        require(path.startswith(label+'/'),'wrong milestone')
    else:
        code=label.removeprefix('Phase ').replace('B-','B').replace('.','')
        if code in ('B22-R1','B31-R1'):code=code.replace('-R','R')
        require(a['archiveFilename'].startswith('DayFlow-'+code+'-'),'wrong phase')
    require(re.fullmatch('[0-9a-fA-F]{64}',a['sha256']),'invalid SHA-256')
    require(all(type(a[k]) in (int,float) and a[k]>0 and int(a[k])==a[k] for k in ('archiveSizeBytes','fileCount','sourceBytes')),'invalid totals')
    tested=a['testedCommitSHA']
    require(isinstance(tested,list) and tested,'missing tested commit')
    ids=tested+[a[k] for k in ('applicationCommit','snapshotCommit') if k in a]
    require(all(re.fullmatch('[0-9a-f]{40}',v) for v in ids),'invalid commit')
    if label.startswith('Phase'):
        require(a.get('applicationCommit') in tested,'missing application commit')
        require(a['archiveFilename'].endswith('-'+a['applicationCommit'][:7]+'.zip'),'wrong phase build')
    if 'applicationCommit' in a:
        require(a['applicationCommit'] in tested,'untested build')
    return ids

def manifest(m,prior):
    require(m['locationBase']=='%USERPROFILE%/DayFlowEvidence' and
            m['backupBase']=='%LOCALAPPDATA%/DayFlowEvidenceBackup','unexpected archive bases')
    rows=m['archives']
    require(isinstance(rows,list) and rows and json.dumps(rows[:len(prior['archives'])],sort_keys=True)==json.dumps(prior['archives'],sort_keys=True),
            'missing or changed historical records')
    for key in ('snapshotCommit','approvalV011','approvalV012'):
        require(m.get(key)==prior.get(key),'historical approval mismatch')
    seen=set()
    names=set()
    for a in rows:
        record(a)
        key=a['archiveLocation'].casefold()
        require(key not in seen and a['archiveFilename'].casefold() not in names,'duplicate archive')
        seen.add(key)
        names.add(a['archiveFilename'].casefold())
    return rows

def members(z,a):
    infos=z.infolist()
    require(len(infos)<=20000,'member limit')
    seen=set()
    total=0
    for i in infos:
        name=valid(i.orig_filename)
        require(name==i.filename and name.casefold() not in seen,'ambiguous or duplicate path')
        seen.add(name.casefold())
        require(stat.S_IFMT(i.external_attr>>16) in (0,stat.S_IFREG) and not i.external_attr&0x410
                and not i.flag_bits&1,'link, directory or encryption')
        require(i.compress_type in (0,8) and i.file_size<=512*MB and i.file_size<=max(MB,500*i.compress_size),
                'member resource limit')
        total+=i.file_size
        require(total<=2048*MB,'expanded size limit')
    require(all('/'.join(n.split('/')[:k]) not in seen for n in seen for k in range(1,n.count('/')+1)),
            'file and directory collision')
    require(z.getinfo('index.json').file_size<=32*MB,'index limit')
    obj=parse(z.read('index.json'))
    rows=obj
    if isinstance(obj,dict):
        rows=obj['files']
        for key,target in [('applicationCommit','applicationCommit'),('workspace','snapshotCommit'),
                           ('approvedCommit','snapshotCommit'),('snapshotCommit','snapshotCommit')]:
            if key in obj:require(obj[key]==a.get(target),'index revision mismatch')
    require(isinstance(rows,list) and len(rows)==a['fileCount']==len(infos)-1,'member count mismatch')
    require({r['member'] for r in rows}==set(z.namelist())-{'index.json'},'member set mismatch')
    require(sum(r['bytes'] for r in rows)==a['sourceBytes'],'source bytes mismatch')
    for r in rows:
        require(type(r['bytes']) is int and r['bytes']==z.getinfo(r['member']).file_size and
                re.fullmatch('[0-9a-fA-F]{64}',r['sha256']),'invalid member record')
    return rows

def restore_sample(z,r,target):
    # Use a generated file name. A member name never becomes an extraction path.
    with target.open('xb') as out,z.open(r['member']) as src:
        while chunk:=src.read(MB):
            out.write(chunk)
    with opened(target,share=1),target.open('rb') as f:
        require(hashlib.file_digest(f,'sha256').hexdigest()==r['sha256'].lower(),'restore mismatch')

def verify_zip(z,a,full,target=None):
    rows=members(z,a)
    if full:
        for r in rows:
            with z.open(r['member']) as f:
                require(hashlib.file_digest(f,'sha256').hexdigest()==r['sha256'].lower(),'member SHA-256 mismatch')
    if target:
        sample=min(rows,key=lambda r:(not r['member'].lower().endswith(('.log','.json','.txt','.jsonl')),r['bytes']==0,r['bytes']))
        restore_sample(z,sample,target)
    return rows

def copy_check(root,a,full,target=None):
    p=root/valid(a['archiveLocation'])
    with pinned(p.parent),opened(p,share=1) as (_,info),p.open('rb') as f:
        require(info.links==1,'archive hard link')
        require((info.high<<32|info.low)==a['archiveSizeBytes']<=2048*MB,'ZIP size mismatch')
        require(hashlib.file_digest(f,'sha256').hexdigest()==a['sha256'].lower(),'ZIP SHA-256 mismatch')
        end=zipfile._EndRecData(f)
        require(end and end[4]<=20000 and end[5]<=32*MB,'central directory limit')
        with zipfile.ZipFile(f) as z:
            rows=verify_zip(z,a,full,target)
    return [info.volume,info.hi,info.lo],rows

def mapping(rows,a,archive):
    folder=ARCH/'HistoricalTests'
    plan=ARCH/'CleanupReports/RunPlan.tsv'
    with pinned(plan.parent),opened(plan,share=1),plan.open(encoding='utf-8-sig') as f:
        wanted={r['source'] for r in rows}
        mapping={v[0]:v[2] for line in f if (v:=line.rstrip().split('\t'))[0] in wanted}
    result=[]
    p=folder/'RunMaterials.zip'
    with pinned(folder),opened(p,share=1),zipfile.ZipFile(p) as z:
        for r in rows:
            name=valid(r['source'])
            sha=r['sha256'].lower()
            if name.startswith('DayFlowDev115/tests/e2e/'):
                raw=git('show',a['snapshotCommit']+':'+name.split('/',1)[1])
                lf=raw.replace(b'\r\n',b'\n')
                original=archive.read(r['member'])
                require(hashlib.sha256(original).hexdigest()==sha,'U01 raw mismatch')
                require(lf==original.replace(b'\r\n',b'\n'),'Git mapping mismatch')
                result.append('git')
            else:
                require(mapping.get(name)==sha,'RunPlan mismatch')
                obj='objects/'+sha
                require(z.getinfo(obj).file_size==r['bytes']<=512*MB,'object size')
                with z.open(obj) as f:
                    require(hashlib.file_digest(f,'sha256').hexdigest()==sha,'mapped object mismatch')
                result.append('object')
    return {kind:result.count(kind) for kind in set(result)}

def provenance():
    refs={}
    for sha in git('log','--format=%H','--',MANIFEST).decode().splitlines():
        m=parse(git('show',sha+':'+MANIFEST))
        for a in m['archives']:
            refs[a['sha256'].lower()]=sha
    return refs

def continuity(current):
    # Walk the DAG without path simplification. Compare every merge parent,
    # including the boundary of a side branch forked before BASELINE.
    try:
        require(git('rev-parse','--is-shallow-repository').strip()==b'false','shallow Git history')
        head=git('rev-parse','HEAD').decode().strip()
        git('merge-base','--is-ancestor',BASELINE,head)
        cache={}
        def load(commit):
            if commit not in cache:
                cache[commit]=parse(git('show',commit+':'+MANIFEST))
            return cache[commit]
        prior=load(BASELINE)
        manifest(prior,prior)
        edges=0
        for line in git('rev-list','--parents','--topo-order','--reverse',BASELINE+'..'+head).decode().splitlines():
            child,*parents=line.split()
            require(parents,'unrelated Git history')
            for parent in parents:
                try:
                    manifest(load(child),load(parent))
                except ValueError as exc:
                    raise ValueError(f'{parent} -> {child}: {exc}') from exc
                edges+=1
        committed=load(head)
        manifest(committed,prior)
        rows=manifest(current,committed)
        require(git('rev-parse','HEAD').decode().strip()==head,'HEAD changed')
        return rows,len(prior['archives']),dict(head=head,baseline=BASELINE,edges=edges,
            committed=len(committed['archives']),pending=len(rows)-len(committed['archives']))
    except (subprocess.CalledProcessError,OSError,KeyError,TypeError,ValueError) as exc:
        raise ValueError(f'Cannot prove historical continuity: {exc}') from exc

def verify(dest,mode):
    path=REPO/MANIFEST
    with pinned(path.parent),opened(path,share=1):
        m=parse(path.read_bytes())
    rows,baseline_count,chain=continuity(m)
    refs=provenance()
    results=[]
    catalog={}
    for n,a in enumerate(rows):
        status=dict(label=a['milestone'],archive=a['archiveFilename'],hash=a['sha256'],
                    review=refs.get(a['sha256'].lower()),errors=[],verified=[])
        results.append(status)
        ids=record(a)
        status['build']=a.get('applicationCommit')
        status['snapshot']=a.get('snapshotCommit',m['snapshotCommit'] if n<2 else None)
        if not status['review']:status['pendingReview']=True
        try:
            for sha in set(ids):
                git('cat-file','-e',sha+'^{commit}')
            source=a.get('applicationCommit',ids[0])
            status['testSources']=len(git('ls-tree','-r','--name-only',source,'--','tests').splitlines())
            if not status['testSources']:status['errors'].append('test tree unavailable')
        except subprocess.CalledProcessError:
            status['errors'].append('Git object unavailable')
        full=mode!='quick' or n>=baseline_count
        status['full']=full
        identities=[]
        for side,root in [('primary',PRIMARY),('mirror',MIRROR)]:
            try:
                target=dest/(str(n)+'-'+side+'.sample') if mode=='restore' else None
                identity,index=copy_check(root,a,full,target)
                require(identity not in identities,'copies share physical identity')
                identities.append(identity)
                status['verified'].append(side)
                if side=='primary':
                    catalog[a['archiveFilename']]=index
                    if mode=='restore' and a['milestone']=='v0.1.5-U01':
                        p=root/valid(a['archiveLocation'])
                        with pinned(p.parent),opened(p,share=1),zipfile.ZipFile(p) as archive:
                            status['mapping']=mapping(index,a,archive)
            except Exception as exc:
                status['errors'].append([side,str(exc)])
    with pinned(path.parent),opened(path,share=1):
        require(parse(path.read_bytes())==m and git('rev-parse','HEAD').decode().strip()==chain['head'],
                'Manifest or HEAD changed, repeat audit')
    put(dest/'verification.json',results)
    put(dest/'catalog.json',catalog)
    return dict(continuity=chain,records=len(rows),copies=sum(len(r['verified']) for r in results),
                failed=sum(bool(r['errors']) for r in results),
                exceptions=[i+1 for i,r in enumerate(results) if r['errors']],
                members=sum(a['fileCount'] for a in rows),bytes=sum(a['archiveSizeBytes'] for a in rows),
                action='Inspect verification.json and the independent copy. Preserve originals.' if any(r['errors'] for r in results) else 'verified')
