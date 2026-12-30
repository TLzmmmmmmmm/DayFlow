"""B31-R01/R02 regression checks. Only synthetic ledgers and managed probes."""
import hashlib,json,sys,unittest
from pathlib import Path
from unittest.mock import patch
import evidence

def early(run):
    data=evidence.verify(run)
    protected={'run.json','finished.json','playwright.log'}
    assert len(data['attempts'])==12
    assert len({a['start']['worker'] for a in data['attempts']})>1
    for a in data['attempts']:
        assert not a['launches'] and a['protected']
        attachments={Path(t['path']).relative_to(run).as_posix() for t in a['end']['attachments']}
        assert attachments<=data['files'].keys()
        output=next(p for p in attachments if p.endswith('/trace.zip')).removesuffix('/trace.zip')
        expected={p for p in data['files'] if p.startswith(output+'/')}
        assert {output+'/input.json',output+'/synthetic.png'}<=expected
        fields=evidence.read(run/output/'input.json')
        assert fields=={k:a['start'][k] for k in ('worker','retry','test')}
        expected.update(e['record'] for e in a['records'])
        print(a['id'],len(a['files']),len(expected),a['missing'])
        assert not protected.intersection(expected)
        protected.update(expected)
        assert set(a['files'])==expected and attachments<=expected
        assert not {'trace','screenshot'}.intersection(a['missing'])
    size=sum(data['files'][k]['bytes'] for k in protected)
    assert (data['protectedFiles'],data['protectedBytes'])==(len(protected),size)
    print('protected',len(protected),size)

class Results(unittest.TestCase):
    def ledger(self,results=('passed',),suite='passed',expected='passed'):
        self.records=[]
        order=[]
        for retry,result in enumerate(results):
            key=hashlib.sha256(f'["run","test",{retry},0]'.encode()).hexdigest()
            order.append(key)
            common=dict(run='run',attempt=key,worker=retry)
            case=dict(common,test='test',retry=retry,repeat=0,parallel=0,location={})
            launch=dict(common,profile=r'out\test\profile',launch=str(retry))
            self.records.extend([dict(case,kind='begin'),dict(case,kind='end',status=result,expected=expected),
                dict(launch,kind='launch',direct=False,output=r'out\test'),dict(launch,kind='claim'),
                dict(launch,kind='opened',pid=1),dict(launch,kind='exit',pid=1,code=0,signal=None),
                dict(common,kind='output',output=r'out\test')])
        self.records.append(dict(run='run',kind='suite',status=suite,attempts=order,tests=[['test',0]]))

    def summary(self,code=0):
        paths=[Path(str(i)+'.json') for i in range(len(self.records))]
        with patch.object(Path,'glob',return_value=paths),patch.object(evidence,'read',side_effect=self.records):
            return evidence.summarize(Path('run'),{'run':'run','exit':code})

    def test_failed_suite_all_passed(self):
        self.ledger(suite='failed')
        data=self.summary(1)
        self.assertTrue(data['interrupted'],(data['interrupted'],data['attempts'][0]['protected']))
        self.assertTrue(data['issues'])

    def test_consistent(self):
        for results,suite,expected in [
            (('passed',),'passed','passed'),(('failed',),'failed','passed'),
            (('failed','passed'),'passed','passed'),(('failed','failed','passed'),'passed','passed'),
            (('failed',),'passed','failed'),(('passed',),'failed','failed')]:
            self.ledger(results,suite,expected)
            data=self.summary(int(suite=='failed'))
            self.assertFalse(data['interrupted'],data.get('issues'))

    def test_inconsistent(self):
        for problem in ['exit','reporter','end','missing test','missing retry','missing output','worker','unexpected success']:
            self.ledger()
            if problem=='reporter':self.records.pop()
            if problem=='end':self.records.pop(1)
            if problem=='missing test':self.records[-1]['tests'].append(['absent',0])
            if problem=='missing retry':self.records[-1]['attempts'].append('absent')
            if problem=='missing output':self.records.pop(-2)
            if problem=='worker':self.records[1]['errors']=[{'message':'worker process exited unexpectedly'}]
            if problem=='unexpected success':self.ledger(('failed',))
            self.assertTrue(self.summary(int(problem=='exit'))['interrupted'],problem)


    def test_output_ownership(self):
        run=Path(r'C:\isolated\run')
        index={'out/one/input.json':{},'out/one/trace.zip':{},'out/other/trace.zip':{}}
        def attempt(key,output,attachments):
            return dict(id=key,workerMatch=True,outputs=[output],records=[],launches=[],
                        protected=[],end=dict(status='failed',attachments=[{'path':p} for p in attachments]))
        bad=[r'\\host\share\secret',r'C:\isolated\run2\out\one\trace.zip',
             r'out\one\trace.zip',str(run/r'out\one\..\other\trace.zip'),
             str(run/r'out\other\trace.zip'),str(run/r'out\one\trace.zip:ads')]
        for path in bad:
            one=attempt('1',r'out\one',[path])
            other=attempt('2',r'out\other',[])
            data=dict(attempts=[one,other],issues=[])
            with patch('builtins.open',side_effect=AssertionError('unexpected I/O')), \
                 patch.object(Path,'resolve',side_effect=AssertionError('dereference')):
                evidence.associate(run,data,index)
            self.assertTrue(data['interrupted'])
            self.assertEqual(one['attachmentFiles'],[])
            self.assertNotIn('out/other/trace.zip',one['files'])
            self.assertEqual(other['files'],['out/other/trace.zip'])
        for path in (r'out\one',r'out\ONE'):
            data=dict(attempts=[attempt('1',r'out\one',[]),attempt('2',path,[])],issues=[])
            evidence.associate(run,data,index)
            self.assertTrue(data['interrupted'])
            self.assertTrue(all(not a['files'] for a in data['attempts']))
            self.assertEqual(set(data['unassignedFiles']),set(index))

    def test_consistency_blocks_cleanup(self):
        from cache import cleanup,ROOT
        from unittest.mock import Mock
        self.ledger(suite='failed')
        data=self.summary(1)
        run=ROOT/('0'*32)
        data.update(meta={'run':run.name,'active':0})
        job=Mock()
        job.count.return_value=0
        with patch('cache.shutil.disk_usage'),patch('cache.plans',side_effect=AssertionError('planned')):
            with self.assertRaisesRegex(ValueError,'incomplete'):
                cleanup(run,data,job,{})

if __name__=='__main__':
    if len(sys.argv)==2 and len(sys.argv[1])==32 and sys.argv[1].isalnum():
        from cache import ROOT
        from windows import pinned
        run=ROOT/sys.argv[1]
        with pinned(run):
            early(run)
    else:
        unittest.main(verbosity=2)
