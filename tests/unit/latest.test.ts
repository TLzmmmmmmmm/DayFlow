import {test,expect} from 'vitest'
import {latestOnly} from '../../src/renderer/hooks/latest'

test('late day, older same-day snapshot and stale errors cannot replace the newest result',async () => {
  const requests = latestOnly<string>()
  const applied:string[] = []
  const pending = [0,1,2,3].map(() => {
    let resolve!: (value:string) => void
    let reject!: () => void
    const promise = new Promise<string>((ok,no) => {resolve=ok; reject=no})
    return {promise,resolve,reject}
  })
  const reads = pending.map(p => requests.run(() => p.promise,x => applied.push(x),() => applied.push('error')))
  pending[3].resolve('today after write')
  pending[2].resolve('today before write')
  pending[1].reject()
  pending[0].resolve('yesterday')
  await Promise.all(reads)
  expect(applied).toEqual(['today after write'])
})
