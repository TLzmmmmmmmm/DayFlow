import assert from 'node:assert/strict'
import test from 'node:test'
import {inspect,auditState,decision} from './dependencies.mjs'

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
test('network errors, malformed reports and advisories cannot pass as zero',()=>{
 const report=(code,total,vulnerabilities)=>({code,data:{metadata:{vulnerabilities:{total}},vulnerabilities}})
 assert.equal(auditState(report(0,0,{})),'CLEAR')
 assert.equal(auditState(report(1,1,{example:{}})),'ADVISORIES')
 for(const r of [null,{code:1,data:{error:{}}},report(1,0,{}),report(0,1,{}),report(null,0,{})])
  assert.equal(auditState(r),'UNVERIFIED')
})
test('release review cannot silently bypass incomplete or broken tree',()=>{
 const input={tree:true,online:true,audits:['CLEAR','CLEAR'],versions:true}
 assert.equal(decision(input),'CLEAR')
 assert.equal(decision({...input,review:true}),'REVIEW')
 assert.equal(decision({...input,tree:false}),'BLOCKED')
 assert.equal(decision({...input,online:false}),'OFFLINE')
 assert.equal(decision({...input,audits:['CLEAR']}),'UNVERIFIED')
 assert.equal(decision({...input,audits:['CLEAR','ADVISORIES']}),'REVIEW')
})
