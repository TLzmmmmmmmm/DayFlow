import {expect,type Page} from '@playwright/test'

// Only in the isolated test page. Hold the three list results after real IPC writes.
// A reload discards the shim. Neither preload nor the production process has a test switch.
type Gate = { waiters: ((fail:boolean) => void)[] }
declare global { interface Window { testReads:Gate } }

export async function holdReads(page:Page) {
  await page.evaluate(() => {
    const original = Promise.all.bind(Promise)
    window.testReads = { waiters:[] }
    Promise.all = ((input:unknown[]) => original(input).then(values => {
      if (values.length !== 3 || !values.every(v => v && typeof v === 'object' &&
        'data' in v && Array.isArray(v.data))) return values
      return new Promise<unknown[]>((resolve,reject) => {
        window.testReads.waiters.push(fail => fail ? reject(Error('test read failure')) : resolve(values))
      })
    })) as typeof Promise.all
  })
}

export async function pending(page:Page,n:number) {
  await expect.poll(() => page.evaluate(() => window.testReads.waiters.length)).toBe(n)
}
export async function release(page:Page,index=0,fail=false) {
  await page.evaluate(async ({index,fail}) => {
    window.testReads.waiters.splice(index,1)[0](fail)
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  },{index,fail})
}
