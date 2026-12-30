"""Windows safety probes. The disposition API is a tripwire in every fault test."""
import _winapi,os,sys,subprocess,unittest,uuid,zlib
from unittest.mock import Mock,patch
from pathlib import Path
import cache,evidence,main
from windows import Job,opened,pinned
from oracle import unchanged

class Boundaries(unittest.TestCase):
    def setUp(self):
        # Keep fixtures for review. No recursive teardown, even for junctions.
        self.run=cache.ROOT/uuid.uuid4().hex
        with pinned(cache.ROOT.parent):
            cache.ROOT.mkdir(exist_ok=True)
            with pinned(cache.ROOT):
                self.run.mkdir()
        (self.run/'ledger').mkdir()
        self.raw=r'out\case\sample'
        self.profile=self.run/self.raw
        self.folder=self.profile/'Code Cache'
        self.path=self.folder/'js/index'
        self.guard=self.run/'protected.db'
        self.guard.write_bytes(cache.HEADER)
        self.contents()
        with opened(self.profile) as (_,i):
            self.owner=cache.identity(i)
        self.index=evidence.inventory(self.run,True)
        with cache.capture(self.run,self.raw,self.owner,self.index) as (s,_):
            self.plan={'snapshot':s}
        self.job=Mock()
        self.job.count.return_value=0
        print(self.id(),self.run.name,flush=True)

    def contents(self):
        for folder in cache.TREE:
            (self.profile/folder).mkdir(exist_ok=True,parents=True)
        body=cache.BODY+b'12345678'
        real=b'(\0\0\0'+zlib.crc32(body).to_bytes(4,'little')+body
        for sub,size in cache.TARGETS.items():
            (self.profile/sub).write_bytes(real if size==48 else cache.HEADER)

    def blocked(self):
        with patch.object(cache,'set_info',side_effect=AssertionError('unsafe disposal')) as call:
            with self.assertRaises((ValueError,OSError)):
                cache.dispose(self.run,self.plan,self.index,self.job)
            call.assert_not_called()
        self.assertEqual(self.guard.read_bytes(),cache.HEADER)

    def test_paths(self):
        for raw in [r'OUT\case\sample',r'out\..\sample',r'out\.\case\sample',r'out\case\a\b',
                    r'out2\case\sample',r'\\server\share\out\case\sample',r'out\case\NUL',
                    r'C:\out\case\sample',r'out\case\sample:stream',r'out\case\sample.','out/case/sample']:
            with self.assertRaises(ValueError):
                cache.relative(raw)

    def test_unknown_and_database(self):
        fake=self.profile/'GPUCache'
        fake.mkdir()
        (fake/'index').write_bytes(cache.HEADER)
        self.assertNotIn('GPUCache/index',cache.TARGETS)
        for name in ('secret.txt','nested','x.db','x.sqlite-wal','x.sqlite-shm','x.sqlite-journal'):
            p=self.folder/name
            p.mkdir() if name=='nested' else p.write_bytes(b'protected')
            self.blocked()
            p.rename(self.run/name)

    def test_changed(self):
        self.path.write_bytes(b'X'*24)
        self.blocked()

    def test_replaced(self):
        self.folder.rename(self.run/'old')
        self.contents()
        self.blocked()

    def test_missing(self):
        self.path.rename(self.run/'moved')
        self.blocked()

    def test_junction(self):
        self.folder.rename(self.run/'protected')
        _winapi.CreateJunction(str(self.run/'protected'),str(self.folder))
        self.blocked()
        with self.assertRaises(ValueError):
            evidence.inventory(self.run,True)

    def test_symlink(self):
        self.path.rename(self.run/'old')
        try:
            self.path.symlink_to(Path(__file__).parent/'nonexistent-target')
        except OSError as exc:
            if exc.winerror!=1314:
                raise
            self.skipTest('Windows symlink privilege unavailable')
        self.blocked()

    def test_reparse_flag(self):
        import windows
        def flagged(handle,pointer):
            pointer._obj.attrs=0x400
            return 1
        with patch.object(windows,'getinfo',flagged):
            self.blocked()

    def test_hardlink(self):
        self.path.rename(self.run/'old')
        os.link(self.guard,self.path)
        self.blocked()

    def test_alternate_stream(self):
        Path(str(self.path)+':private').write_bytes(b'secret')
        self.blocked()

    def test_locked_and_denied(self):
        with opened(self.path,0x80000000,0):
            self.blocked()
        with patch.object(cache,'opened',side_effect=PermissionError()):
            self.blocked()

    def test_active_electron(self):
        job=Job()
        self.job=job
        exe=Path('node_modules/electron/dist/electron.exe').absolute()
        script=self.run/'live.cjs'
        script.write_text("const {app}=require('electron');app.whenReady().then(()=>{"
                          "console.log('ready');setTimeout(()=>app.quit(),1500)})")
        cmd=[sys.executable,'-B',main.__file__,'_child',str(exe),'--user-data-dir='+str(self.profile),str(script)]
        try:
            with subprocess.Popen(cmd,stdin=subprocess.PIPE,stdout=subprocess.PIPE) as child:
                job.attach(child)
                child.stdin.write(b'go\n')
                child.stdin.flush()
                for line in child.stdout:
                    if b'ready' in line:
                        break
                self.assertGreaterEqual(job.count(),2)
                with self.assertRaisesRegex(ValueError,'unauthorized'):
                    cache.cleanup(self.run,{'meta':{'run':self.run.name}},job,{})
                self.assertEqual(child.wait(),0)
        finally:
            job.close()

    def test_shared_and_unknown(self):
        a=dict(profiles=[self.raw],protected=[],end=dict(status='passed',expected='passed'),id='one')
        b=dict(a,id='two',protected=['failed'])
        skips=[]
        self.assertEqual(cache.plans(self.run,dict(attempts=[a,b]),skips),[])
        self.assertEqual(len(skips),2)
        self.assertEqual(main.audit('scan',self.run.name)[0]['state'],'review')
        with self.assertRaises(ValueError):
            cache.cleanup(self.run.parent/('prefix'+self.run.name),{'meta':{}},self.job,{})

    def test_archive_or_verify_failure(self):
        with patch.object(evidence,'put',side_effect=OSError('archive failed')):
            with self.assertRaises(OSError):
                evidence.seal(self.run,dict(run=self.run.name))
        evidence.seal(self.run,dict(run=self.run.name))
        evidence.verify(self.run)
        (self.run/'index.json').write_bytes(b'bad')
        with self.assertRaises(ValueError):
            evidence.verify(self.run)
        self.assertEqual(main.audit('verify',self.run.name)[0]['state'],'review')

    def test_interrupted(self):
        for stage in ('run.json','cleanup.jsonl'):
            result=subprocess.run([sys.executable,'-B','-c',
                "import os,sys;open(sys.argv[1],'x').write('{}');os._exit(71)",str(self.run/stage)],check=False)
            self.assertEqual(result.returncode,71)
            before=evidence.inventory(self.run,True)
            self.assertEqual(main.audit('interrupted',self.run.name)[0]['state'],'review')
            self.assertEqual(evidence.inventory(self.run,True),before)
            self.assertTrue((self.run/stage).is_file())

    def test_negative(self):
        with self.assertRaises(AssertionError):
            unchanged(self.index,{},set(self.plan['snapshot']['files']))
