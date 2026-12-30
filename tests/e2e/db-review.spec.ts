import {register,root,recordOutput} from '../../tools/workspace/records'
import {test,expect,type TestInfo} from '../managed'
import {execFileSync,spawnSync} from 'node:child_process'
import {writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import electron from 'electron'

const build=root?resolve('test-results/store',process.env.DAYFLOW_RUN_ID!,process.env.TEST_WORKER_INDEX??'discovery'):resolve('test-results/store')

test.beforeAll(({},info) => {
  recordOutput(info)
  execFileSync(process.execPath,[resolve('node_modules/typescript/bin/tsc'),'-p','tests/db','--outDir',build],{stdio:'inherit'})
})

function runChild(name:string,info:TestInfo){
  const profile=info.outputPath('isolated')
  register(profile,true)
  const result=spawnSync(electron as unknown as string,[
    '--user-data-dir='+profile,resolve(build,'tests/db/review.js'),name,profile
  ],{encoding:'utf8',timeout:15000})
  const stdout=result.stdout??'',stderr=result.stderr??''
  const lastStage=stdout.split(/\r?\n/).findLast(line=>line.startsWith('[sqlite-stage] '))??'no stage reported'
  const diagnostic={name,exitCode:result.status,signal:result.signal,lastStage,
    error:result.error?.message??null,stdout,stderr}
  const body=JSON.stringify(diagnostic,null,2)
  writeFileSync(info.outputPath('sqlite-child.json'),body)
  return {result,diagnostic,body}
}

for(const name of ['R01','R03-task','R03-step','R03-multi','R04-view','R04-table','R04-column','R05']){
  test('M3-'+name+' SQLite regression',async ({},info)=>{
    const {result,diagnostic,body}=runChild(name,info)
    if(diagnostic.stdout)process.stdout.write(diagnostic.stdout)
    if(diagnostic.stderr)process.stderr.write(diagnostic.stderr)
    if(result.error||result.signal!==null||result.status!==0||
       diagnostic.lastStage!=='[sqlite-stage] assertions passed and connections closed'){
      console.error(body)
      await info.attach('sqlite-child.json',{body,contentType:'application/json'})
      throw result.error??new Error('SQLite '+name+' failed: '+body)
    }
  })
}

test('R07 diagnostic records a deliberate unknown SQLite case',({},info)=>{
  const {diagnostic}=runChild('invalid-case',info)
  expect(diagnostic).toMatchObject({exitCode:1,signal:null,error:null,lastStage:'[sqlite-stage] connections closed'})
  expect(diagnostic.stderr).toContain('Unknown case')
  expect(diagnostic.stdout).not.toContain('assertions passed')
})
