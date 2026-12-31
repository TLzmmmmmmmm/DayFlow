import assert from 'node:assert/strict'
import test from 'node:test'
import {inspect,auditState,decision,auditEnv,scopeArgs,scopeVerified} from './dependencies.mjs'

const pkg={name:'sample',version:'1.0.0',dependencies:{example:'1.2.3'}}
const row={version:'1.2.3',resolved:'https://registry.npmjs.org/example/-/example-1.2.3.tgz',integrity:'sha512-'+'A'.repeat(86)+'=='}
const local={name:'example',version:'1.2.3'}
const scan=(patch={},installed=local,root=pkg)=>inspect(pkg,{lockfileVersion:3,packages:{'':root,'node_modules/example':{...row,...patch}}},()=>installed)

test('lock matches installed package and exact declared version',()=>{
 assert.deepEqual(scan().problems,[])
 assert(scan({},local,{...pkg,dependencies:{example:'^1.2.3'}}).problems.length)
 assert(scan({version:'1.2.4'}).problems.length)
 assert(scan({},null).problems.length)
 assert(scan({}, {...local,version:'1.0.0'}).problems.length)
})
test('reject unverified sources and absent integrity',()=>{
 for(const resolved of ['git+https://example.org/a','file:../x','https://registry.npmjs.org.example.org/a','https://registry.npmjs.org/other/-/x.tgz'])
  assert(scan({resolved}).problems.length)
 assert(scan({integrity:null}).problems.length)
})
test('platform optional absence and lifecycle review are distinct',()=>{
 const optional={name:'sample',version:'1.0.0'}
 const result=inspect(optional,{lockfileVersion:3,packages:{'':optional,'node_modules/example':{...row,optional:true}}},()=>null)
 assert.deepEqual(result.problems,[])
 assert(scan({hasInstallScript:true}).inventory[0].needsReview)
})
for(const mode of ['development','production'])test('verified scopes under '+mode,()=>{
 const inherited={NODE_ENV:mode,NPM_CONFIG_OMIT:'dev',npm_config_include:'dev',npm_config_only:'prod',PATH:'ok'}
 assert.deepEqual(auditEnv(inherited),{NODE_ENV:'development',PATH:'ok'})
 assert.equal(inherited.NODE_ENV,mode)
 const project={...pkg,devDependencies:{tool:'2.0.0'}}
 const prod={example:local},full={...prod,tool:{version:'2.0.0'}}
 for(const production of [true,false]){
  assert(scopeArgs(production).includes(production?'--omit=dev':'--include=dev'))
  const verify=(dependencies,code=0)=>scopeVerified(project,production,{code,data:{dependencies}})
  assert(verify(production?prod:full))
  assert(!verify(production?full:prod))
  assert(!verify(undefined))
  assert(!verify(production?prod:full,1))
 }
})
const zero={info:0,low:0,moderate:0,high:0,critical:0,total:0}
const report=(code,counts={},vulnerabilities={})=>({code,data:{metadata:{vulnerabilities:{...zero,...counts}},vulnerabilities}})
test('counts match each advisory and exit at audit level info',()=>{
 assert.equal(auditState(report(0)),'CLEAR')
 for(const severity of Object.keys(zero).slice(0,-1)){
  const counts={[severity]:1,total:1},items={example:{severity}}
  assert.equal(auditState(report(1,counts,items)),'ADVISORIES')
  for(const bad of [undefined,null,-1,0.5,'0',false,NaN,Number.MAX_SAFE_INTEGER+1])
   assert.equal(auditState(report(0,{[severity]:bad})),'UNVERIFIED')
  for(const item of [null,{},[],{severity:'unknown'},{severity:severity==='high'?'low':'high'}])
   assert.equal(auditState(report(1,counts,{example:item})),'UNVERIFIED')
  assert.equal(auditState(report(0,counts,items)),'UNVERIFIED')
 }
})
test('network errors, malformed reports and advisories cannot pass as zero',()=>{
 const missing=report(0)
 delete missing.data.metadata.vulnerabilities.high
 for(const r of [null,missing,{code:1,data:{error:{}}},report(1),report(0,{high:1}),report(0,{total:'0'}),
  report(1,{high:1,total:1}),report(0,{},[]),report(0,{},null),report(null),report(2),{...report(0),error:'ETIMEDOUT'}])
  assert.equal(auditState(r),'UNVERIFIED')
})
test('release review cannot silently bypass incomplete or broken tree',()=>{
 const input={tree:true,online:true,audits:['CLEAR','CLEAR'],versions:true}
 assert.equal(decision(input),'CLEAR')
 assert.equal(decision({...input,review:true}),'REVIEW')
 assert.equal(decision({...input,tree:false}),'BLOCKED')
 assert.equal(decision({...input,online:false}),'OFFLINE')
 assert.equal(decision({...input,audits:['CLEAR']}),'UNVERIFIED')
 assert.equal(decision({...input,audits:['CLEAR','UNVERIFIED'],review:true}),'UNVERIFIED')
 assert.equal(decision({...input,audits:['CLEAR','ADVISORIES']}),'REVIEW')
})
