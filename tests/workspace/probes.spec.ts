import {test,expect} from '../managed'
import {launchDayFlow} from '../e2e/window'
import {writeFileSync,mkdirSync,statSync} from 'node:fs'

test.skip(!process.env.DAYFLOW_RUN,'Synthetic managed probes only')
for(const name of ['pass','regenerate','flaky','twice','always','teardown','timeout','crash','launch','worker']){
  test.describe(name,()=>{
    test.afterEach(()=>{if(name==='teardown')throw Error('synthetic teardown failure')})
    test('profile lifecycle',async({},info)=>{
      writeFileSync(info.outputPath('input.json'),JSON.stringify({name,retry:info.retry}))
      if(name==='launch')process.env.DAYFLOW_TEST_EXE=info.outputPath('missing.exe')
      if(name==='regenerate'){
        for(const kind of ['js','wasm'])mkdirSync(info.outputPath('sample','Code Cache',kind,'index-dir'),{recursive:true})
      }
      const app=await launchDayFlow(info.outputPath('sample'))
      const page=await app.firstWindow()
      try {
        await expect(page.getByPlaceholder('Add a task…')).toBeEnabled()
        await page.evaluate(()=>console.log('synthetic renderer diagnostic'))
        if(name==='crash'){
          const exited=app.waitForEvent('close')
          await app.evaluate(()=>{setImmediate(()=>process.exit(93))}).catch(()=>{})
          await exited
          throw Error('synthetic abnormal Electron exit')
        }
        if(name==='timeout'){
          test.setTimeout(2500)
          await new Promise(resolve=>setTimeout(resolve,4000))
        }
        if(name==='always'||(name==='flaky'&&!info.retry)||(name==='twice'&&info.retry<2)){
          await page.screenshot({path:info.outputPath('failure.png')})
          throw Error('synthetic GPU layout failure '+info.retry)
        }
      }finally{if(name!=='crash')await app.close()}
      if(name==='regenerate')for(const kind of ['js','wasm']){
        expect(statSync(info.outputPath('sample','Code Cache',kind,'index')).size).toBe(24)
        expect(statSync(info.outputPath('sample','Code Cache',kind,'index-dir','the-real-index')).size).toBe(48)
      }
      if(name==='worker')process.exit(57)
    })
  })
}

async function earlyFailure(info:import('@playwright/test').TestInfo){
  writeFileSync(info.outputPath('input.json'),JSON.stringify({test:info.testId,retry:info.retry,worker:info.workerIndex}))
  // A synthetic 1px image, not a capture of an Electron window.
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')
  const path=info.outputPath('synthetic.png')
  writeFileSync(path,png)
  await info.attach('synthetic screenshot',{path,contentType:'image/png'})
  throw Error('synthetic pre-launch failure')
}

test.describe('early setup',()=>{
  test.beforeEach(async({},info)=>earlyFailure(info))
  test('preparation',()=>{})
})
const broken=test.extend<{broken:boolean}>({
  broken:async({},use,info)=>{
    await earlyFailure(info)
    await use(true)
  }
})
broken('early fixture',async({broken})=>{expect(broken).toBe(true)})
test('early body',async({},info)=>earlyFailure(info))
test('declared failure',async()=>{
  test.fail()
  throw Error('intentional expected failure')
})
