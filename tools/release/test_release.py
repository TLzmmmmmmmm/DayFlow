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

def run(dest):
    global DEST
    DEST=dest
    import checks,review_checks,main,cache
    suite=unittest.TestSuite(unittest.defaultTestLoader.loadTestsFromModule(m)
                             for m in (__import__(__name__),checks,review_checks))
    with patch.object(main,'ROOT',dest/'synthetic'),patch.object(cache,'ROOT',dest/'synthetic'):
        result=unittest.TextTestRunner(verbosity=2).run(suite)
    return dict(tests=result.testsRun,failed=len(result.errors)+len(result.failures),skipped=len(result.skipped))
