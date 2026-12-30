"""One-shot reports; no removal or approval commands."""
import argparse,json,uuid,time,re
from audit import BASE,HOME,audit,pinned,put,read,require

def diff(a,b):
    return {k:{label:b[k].get(label,0)-a[k].get(label,0)
               for label in a[k].keys()|b[k].keys()} for k in ('totals','categories')}

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('mode',choices=['size','compare','quick','full','restore','candidates','test'])
    parser.add_argument('args',nargs='*')
    opt=parser.parse_args()
    with pinned(HOME):
        BASE.mkdir(exist_ok=True)
        with pinned(BASE):
            name=opt.mode+'-'+uuid.uuid4().hex
            dest=BASE/name
            dest.mkdir()
            print(name,flush=True)
            with pinned(dest):
                start=time.monotonic()
                try:
                    if opt.mode=='size':
                        result=audit(dest,opt.args)
                    elif opt.mode=='compare':
                        def load(key):
                            require(re.fullmatch('(size|candidates)-[0-9a-f]{32}',key),'invalid snapshot')
                            with pinned(BASE/key):
                                return read(BASE/key/'sizes.json')
                        a,b=map(load,opt.args)
                        result=diff(a,b)
                    elif opt.mode in ('full','quick','restore'):
                        from history import verify
                        result=verify(dest,opt.mode)
                    elif opt.mode=='candidates':
                        from policy import classify
                        result=classify(dest)
                    elif opt.mode=='test':
                        from test_release import run
                        result=run(dest)
                    else:
                        raise ValueError('unsupported')
                except Exception as exc:
                    put(dest/'error.json',dict(error=str(exc),kind=type(exc).__name__))
                    result=dict(failed=1,action='Inspect private error.json. Preserve all inputs.')
                result.update(snapshot=name,seconds=round(time.monotonic()-start,2))
                put(dest/'public.json',result)
                print(json.dumps(result,ensure_ascii=False))
                return int(bool(result.get('failed')))

if __name__=='__main__':
    raise SystemExit(main())
