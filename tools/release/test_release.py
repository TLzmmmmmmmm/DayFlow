"""Read-only policy and verifier fault tests. Fixtures live under a new audit UUID."""
import _winapi,hashlib,io,json,os,stat,unittest,warnings,zipfile
from unittest.mock import patch
from pathlib import Path
import audit,history,policy
from windows import opened,pinned
from cli import diff

def sha(b):
    return hashlib.sha256(b).hexdigest()

def fixture(extra=None,omit=False,payload=b'test',index=None):
    stream=io.BytesIO()
    row=dict(member='proof.log',sha256=sha(b'test'),bytes=4)
    with zipfile.ZipFile(stream,'w') as z:
        if not omit:z.writestr('proof.log',payload)
        if extra is not None:
            with warnings.catch_warnings():
                warnings.simplefilter('ignore',UserWarning)
                z.writestr(extra,b'other')
        z.writestr('index.json',json.dumps(index if index is not None else [row]))
    b=stream.getvalue()
    a=dict(milestone='v0.1.6',archiveLocation='v0.1.6/DayFlow-v0.1.6-1111111.zip',
           archiveFilename='DayFlow-v0.1.6-1111111.zip',testedCommitSHA=['1'*40],applicationCommit='1'*40,
           sha256=sha(b),archiveSizeBytes=len(b),fileCount=1,sourceBytes=4)
    return a,b

class Management(unittest.TestCase):
    def setUp(self):
        self.base=DEST/self._testMethodName
        self.base.mkdir()

    def test_identity_alias_nested_cycle(self):
        a=self.base/'inner'
        a.mkdir()
        (a/'first').write_bytes(b'abcd')
        os.link(a/'first',a/'second')
        (a/'third').write_bytes(b'abcd')
        _winapi.CreateJunction(str(self.base),str(a/'loop'))
        files,dirs,skips=audit.inventory({'main':self.base,'nested':a,'same':Path(str(self.base).upper())})
        self.assertEqual((len(files),len(dirs),len(skips)),(3,2,3))
        self.assertEqual(sum(f['bytes'] for f in files if not f['alias']),8)
        self.assertEqual(sum(f['bytes'] for f in files),12)

    def test_changes_during_scan(self):
        (self.base/'sample').write_text('x')
        original=audit.entries
        def change(h):
            first=original(h)
            if 'new' not in first:(self.base/'new').write_bytes(b'new')
            return first
        with patch.object(audit,'entries',change):
            files,_,skips=audit.inventory({'test':self.base})
        self.assertEqual((len(files),len(skips)),(1,1))

    def test_denied_locked_boundary(self):
        p=self.base/'keep'
        p.write_bytes(b'abcd')
        (self.base/'denied').mkdir()
        def guard(path,*args,**kw):
            if path.name=='denied':raise PermissionError('synthetic')
            return opened(path,*args,**kw)
        with patch.object(audit,'opened',guard):
            files,_,skips=audit.inventory({'test':self.base})
            self.assertEqual(len(skips),1)
        with opened(p,0x80000000,0),self.assertRaises(OSError):
            audit.content({'test':self.base},files[0])
        with self.assertRaises(ValueError),pinned(self.base/'..'):
            self.fail('escaped')

    def test_compare(self):
        a={'totals':{'unique':4},'categories':{'a':4}}
        b={'totals':{'unique':8},'categories':{'b':8}}
        self.assertEqual(diff(a,b)['categories'],{'a':-4,'b':8})

    def test_zip_corruption_crc(self):
        a,b=fixture()
        for damaged in [b[:-39],b.replace(b'test',b'fail',1)]:
            with self.assertRaises(zipfile.BadZipFile),zipfile.ZipFile(io.BytesIO(damaged)) as z:
                history.verify_zip(z,a,True)

    def test_members(self):
        for a,b in [fixture(omit=True),fixture(extra='proof.log'),fixture(extra='more'),
                    fixture(payload=b'fail'),fixture(index=[])]:
            with self.assertRaises(ValueError),zipfile.ZipFile(io.BytesIO(b)) as z:
                history.verify_zip(z,a,True)

    def test_zip_paths(self):
        link=zipfile.ZipInfo('link')
        link.external_attr=(stat.S_IFLNK|0o777)<<16
        for extra in ['../escape','/absolute','C:/absolute','a\\b','dir:stream','NUL','PROOF.LOG',link]:
            a,b=fixture(extra=extra)
            # Windows ZipFile converts backslashes on write. Inject the raw separator in both headers.
            if extra==r'a\b':b=b.replace(b'a/b',br'a\b')
            with self.assertRaisesRegex(ValueError,'unsafe|ambiguous|link'),zipfile.ZipFile(io.BytesIO(b)) as z:
                history.verify_zip(z,a,True)

    def test_copy_missing_wrong_hash(self):
        a,b=fixture()
        p=self.base/a['archiveLocation']
        p.parent.mkdir()
        with self.assertRaises(OSError):history.copy_check(self.base,a,True)
        p.write_bytes(b)
        history.copy_check(self.base,a,True)
        with self.assertRaisesRegex(ValueError,'SHA-256'):
            history.copy_check(self.base,dict(a,sha256='0'*64),True)
        mirror=self.base/'backup'/a['archiveLocation']
        mirror.parent.mkdir(parents=True)
        mirror.write_bytes(b.replace(b'test',b'fail',1))
        with self.assertRaisesRegex(ValueError,'SHA-256'):
            history.copy_check(self.base/'backup',a,True)

    def test_manifest_identity(self):
        a,_=fixture()
        m=dict(archives=[a],locationBase='%USERPROFILE%/DayFlowEvidence',
               backupBase='%LOCALAPPDATA%/DayFlowEvidenceBackup')
        history.manifest(m,m)
        for rows in ([],[a,a],[dict(a,applicationCommit='2'*40)],[dict(a,milestone='v0.1.5')]):
            with self.assertRaises(ValueError):history.manifest(dict(m,archives=rows),m)
        with self.assertRaises(ValueError):history.record(dict(a,milestone='v0.1.5'))
        with self.assertRaises(ValueError):history.record(dict(a,applicationCommit='2'*40))

    def test_legacy_and_restore_failure(self):
        row=dict(member='proof.log',sha256=sha(b'test'),bytes=4)
        a,b=fixture(index=dict(files=[row],applicationCommit='1'*40))
        with zipfile.ZipFile(io.BytesIO(b)) as z:
            history.verify_zip(z,a,True,self.base/'new')
            with self.assertRaises(FileExistsError):history.verify_zip(z,a,True,self.base/'new')
            with self.assertRaisesRegex(ValueError,'revision'):
                history.verify_zip(z,dict(a,applicationCommit='2'*40),True)

    def test_historical_mapping(self):
        label='DayFlowEvidence115U01/x'
        digest=sha(b'abcd')
        for d in ['CleanupReports','HistoricalTests']:(self.base/d).mkdir()
        (self.base/'CleanupReports/RunPlan.tsv').write_text(label+'\t4\t'+digest+'\tarchive\n')
        with zipfile.ZipFile(self.base/'HistoricalTests/RunMaterials.zip','x') as z:
            z.writestr('objects/'+digest,b'abcd')
        with patch.object(history,'ARCH',self.base):
            row=dict(source=label,sha256=digest,bytes=4)
            self.assertEqual(history.mapping([row],{},None),{'object':1})
            with self.assertRaises(ValueError):history.mapping([dict(row,source='wrong')],{},None)

    def test_release_guard(self):
        for *_,digest in policy.RELEASES.values():
            self.assertEqual(policy.policy('installer','same.exe',digest),'KEEP')
            self.assertEqual(policy.policy('installer','same.exe','0'*64),'REVIEW')
        for label in ('deployment','recovery','preview.data','preview.app','managed tests','test archive','personal.legacy'):
            self.assertIn(policy.policy(label,'x'),('KEEP','BLOCKED'))
        original={'hashes':{'file':'one'}}
        key=next(iter(policy.BUILDS))
        known={key:original,policy.RETAIN:original}
        self.assertTrue(policy.eligible(key,known,True,True))
        self.assertFalse(policy.eligible(key,known,False,True))
        self.assertFalse(policy.eligible(key,known,True,False))
        self.assertFalse(policy.eligible(policy.RETAIN,known,True,True))
        known[key]={'hashes':{'file':'changed'}}
        self.assertFalse(policy.eligible(key,known,True,True))

    def test_candidate_identity_changed(self):
        p=self.base/'candidate'
        p.write_bytes(b'1234')
        roots={'test':self.base}
        files,_,_=audit.inventory(roots)
        old=audit.content(roots,files[0])
        p.write_bytes(b'other')
        with self.assertRaises(ValueError):audit.content(roots,files[0])
        self.assertNotEqual(old,sha(p.read_bytes()))

    def test_exact_scope(self):
        repo=self.base/'repo'
        build='b31-6e199c4'
        for key in (build,policy.RETAIN):
            folder=repo/'dist'/key/'win-unpacked'
            folder.mkdir(parents=True)
            for i in range(100):(folder/f'{i}.dll').write_bytes(b'ab')
        for prefix in ('test-results/'+build,'dist/'+build+'/old','dist/'+build+'-other'):
            folder=repo/prefix/'win-unpacked'
            folder.mkdir(parents=True)
            for suffix in ('.txt','.sqlite','.db-wal','.db-shm','.db-journal'):
                (folder/('foo'+suffix)).write_bytes(b'x')
        audit.put(self.base/'verification.json',[dict(build=x,errors=[]) for x in policy.BUILDS.values()])
        audit.put(self.base/'catalog.json',{})
        with (patch.object(policy,'REPO',repo),patch.object(audit,'registered',return_value={'repo':repo}),
              patch.object(policy,'verify',return_value={'failed':0}),patch.object(policy,'idle',return_value=True),
              patch.object(policy,'release_proof',return_value={'synthetic':{'ok':True}}),
              patch.object(policy,'TREE_HASH',policy.fingerprint({f'{i}.dll':sha(b'ab') for i in range(100)}))):
            result=policy.classify(self.base)
        report=audit.read(self.base/'candidates.json')
        self.assertEqual(set(report['candidates']),{build})
        self.assertEqual(result['totals']['CANDIDATE'],200)
        self.assertEqual(result['totals']['BLOCKED'],12)
        self.assertEqual(report['decisions']['CANDIDATE unpacked repo/dist/'+build+'/win-unpacked']['files'],100)

    def test_committed_loss(self):
        repo=self.base/'repo'
        path=repo/history.MANIFEST
        path.parent.mkdir(parents=True)
        with patch.object(history,'REPO',repo):
            history.git('init','-q')
            def commit():
                history.git('add','.')
                history.git('-c','user.email=test@example.invalid','-c','user.name=test',
                            '-c','commit.gpgsign=false','commit','-qm','fixture')
                return history.git('rev-parse','HEAD').decode().strip()
            (repo/'tests').mkdir()
            (repo/'tests/t').write_text('test')
            source=commit()
            a,b=fixture()
            a.update(applicationCommit=source,testedCommitSHA=[source])
            m=dict(snapshotCommit=source,archives=[a],locationBase='%USERPROFILE%/DayFlowEvidence',
                   backupBase='%LOCALAPPDATA%/DayFlowEvidenceBackup')
            def save(rows):
                path.write_text(json.dumps(dict(m,archives=rows)))
                return commit()
            base=save([a])
            extra=dict(a,archiveLocation=a['archiveLocation'].replace('111','222'),
                       archiveFilename=a['archiveFilename'].replace('111','222'),sha256='2'*64)
            save([a,extra])
            save([a])
            for side in ('primary','mirror'):
                p=self.base/side/a['archiveLocation']
                p.parent.mkdir(parents=True)
                p.write_bytes(b)
            with (patch.object(history,'BASELINE',base),patch.object(history,'PRIMARY',self.base/'primary'),
                  patch.object(history,'MIRROR',self.base/'mirror')):
                with self.assertRaisesRegex(ValueError,'historical'):
                    history.verify(self.base,'full')

    def test_binding_drift(self):
        import copy
        for build in ('b31-6e199c4',policy.RETAIN):
            prefix='dist/'+build+'/win-unpacked'
            t=dict(root='tree',path='a.dll',volume=1,id=2,birth=3,modified=4,change=5,
                   bytes=6,allocation=7,alias=False)
            f=dict(t,root='repo',path=prefix+'/a.dll',category='unpacked')
            data=dict(roots={'repo':str(policy.REPO)},files=[f],directories=[('repo',prefix,1,9)],skips=[])
            item=dict(files=[t],directories=[('tree','.',1,9)],hashes={'a.dll':'abc'})
            self.assertEqual(policy.bind(build,item,data),{('repo',f['path']):build})
            for field,value in [('root','runs'),('category','source'),('category','recovery'),
                                ('path',prefix+'2/a.dll'),('alias',True),('sha256','wrong')]+[
                                (key,99) for key in ('id','volume','birth','modified','change','bytes','allocation')]:
                with self.subTest(build=build,field=field),self.assertRaises(ValueError):
                    policy.bind(build,item,dict(data,files=[dict(f,**{field:value})]))
            for change in [dict(files=[]),dict(files=[f,dict(f,path=prefix+'/b.dll')]),
                           dict(directories=[('repo',prefix,1,10)]),
                           dict(skips=[dict(path=str(policy.REPO/prefix/'link'))])]:
                with self.assertRaises(ValueError):policy.bind(build,item,dict(data,**change))
            for suffix in ('.db','.sqlite','.sqlite3','-WAL','-SHM','-journal','.journal'):
                x=copy.deepcopy(item)
                name='a'+suffix
                x['files'][0]['path']=name
                x['hashes']={name:'abc'}
                with self.assertRaisesRegex(ValueError,'protected'):
                    policy.bind(build,x,dict(data,files=[dict(f,path=prefix+'/'+name)]))
            p=dict(files=1,logical=6,allocatedEstimate=7)
            policy.reconcile({build:p},{build:item},{build:[f]})
            for k in p:
                with self.assertRaises(ValueError):
                    policy.reconcile({build:dict(p,**{k:0})},{build:item},{build:[f]})
            with self.assertRaises(ValueError):
                policy.reconcile({build:p},{build:item},{build:[dict(f,id=10)]})

    def test_live_tree_guards(self):
        for fault in ('hardlink','junction','modified','added','missing','database'):
            folder=self.base/fault
            folder.mkdir()
            for i in range(99):(folder/str(i)).write_bytes(b'a')
            if fault=='hardlink':os.link(folder/'1',self.base/'outside')
            if fault=='junction':_winapi.CreateJunction(str(self.base),str(folder/'redirect'))
            if fault=='added':(folder/'extra').write_bytes(b'a')
            if fault!='missing':
                (folder/('x.db' if fault=='database' else '99')).write_bytes(b'b' if fault=='modified' else b'a')
            with (self.subTest(fault=fault),self.assertRaises(ValueError),
                  patch.object(policy,'TREE_HASH',policy.fingerprint({str(i):sha(b'a') for i in range(100)}))):
                policy.tree(folder)

    def test_branch_history(self):
        from subprocess import CalledProcessError
        a,_=fixture()
        def entry(s):
            return dict(a,archiveFilename=a['archiveFilename'].replace('111',s),
                        archiveLocation=a['archiveLocation'].replace('111',s),sha256=s[0]*64)
        b,c,d=map(entry,('222','333','444'))
        def doc(rows):
            return dict(archives=rows,locationBase='%USERPROFILE%/DayFlowEvidence',
                        backupBase='%LOCALAPPDATA%/DayFlowEvidenceBackup')
        docs={'base':doc([a]),'left':doc([a,b,c]),'right':doc([a,b]),'merge':doc([a,b,c])}
        def git(*args):
            if args[0]=='rev-parse':return b'false' if args[1].startswith('--') else b'merge'
            if args[0]=='merge-base':return b''
            if args[0]=='rev-list':return b'left base\nright base\nmerge left right'
            if args[0]=='show':return json.dumps(docs[args[1].split(':')[0]]).encode()
            raise AssertionError(args)
        with patch.object(history,'BASELINE','base'),patch.object(history,'git',side_effect=git):
            self.assertEqual(history.continuity(doc([a,b,c,d]))[2]['pending'],1)
            for rows in ([a],[a,c],[a,b],[a,b,d],[a,b,c,c],[a,dict(b,sourceBytes=8),c]):
                docs['merge']=doc(rows)
                with self.assertRaises(ValueError):history.continuity(docs['merge'])
            docs['merge']=doc([a,b,c])
            docs['right']=doc([a,d])
            with self.assertRaises(ValueError):history.continuity(docs['merge'])
        with patch.object(history,'git',side_effect=CalledProcessError(1,'git')):
            with self.assertRaisesRegex(ValueError,'continuity'):history.continuity(doc([a]))
        with patch.object(history,'git',return_value=b'true'):
            with self.assertRaisesRegex(ValueError,'shallow'):history.continuity(doc([a]))

    def test_directory_replacement(self):
        repo=self.base/'repo'
        key='b31-6e199c4'
        folder=repo/'dist'/key/'win-unpacked'
        folder.mkdir(parents=True)
        (folder/'a.dll').write_bytes(b'a')
        files,dirs,skips=audit.inventory({'repo':repo})
        audit.summary(files,dirs,skips)
        data=dict(files=files,directories=dirs,skips=skips,roots={'repo':str(repo)})
        saved=folder.with_name('original')
        folder.rename(saved)
        folder.mkdir()
        (saved/'a.dll').rename(folder/'a.dll')
        new,layout,_=audit.inventory({'tree':folder})
        with patch.object(policy,'REPO',repo),self.assertRaisesRegex(ValueError,'directory drift'):
            policy.bind(key,dict(files=new,directories=layout),data)

def run(dest):
    global DEST
    DEST=dest
    import checks,review_checks,main,cache
    suite=unittest.TestSuite(unittest.defaultTestLoader.loadTestsFromModule(m)
                             for m in (__import__(__name__),checks,review_checks))
    with patch.object(main,'ROOT',dest/'synthetic'),patch.object(cache,'ROOT',dest/'synthetic'):
        result=unittest.TextTestRunner(verbosity=2).run(suite)
    return dict(tests=result.testsRun,failed=len(result.errors)+len(result.failures),skipped=len(result.skipped))
