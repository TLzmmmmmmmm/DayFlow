"""Independent postcondition for synthetic workspaces; never deletes anything."""
import sys
from evidence import verify

def unchanged(before,after,allowed):
    lost={p for p in before if before[p]!=after.get(p)}
    if lost-allowed:
        raise AssertionError('protected loss: '+str(lost-allowed))

def retention(run):
    from cache import check_report,read
    report=read(run/'report.json')
    data=check_report(run,report) if report['state']=='complete' else verify(run)
    for a in data['attempts']:
        end=a['end']
        if end['status']=='passed':
            continue
        assert end['errors'] and a['protected']
        if a['start']['title'][-2] in ('flaky','twice','always'):
            for suffix in ['input.json','.sqlite','failure.png','.zip','.jsonl','Code Cache/js/index']:
                assert any(p.endswith(suffix) for p in a['files']),suffix
        print(a['id'],end['status'],len(a['files']),a['missing'])

if __name__=='__main__' and sys.argv[1:] == ['negative']:
    unchanged({'GPUCache/protected.db':1,'Code Cache/js/index':2},{},{'Code Cache/js/index'})
