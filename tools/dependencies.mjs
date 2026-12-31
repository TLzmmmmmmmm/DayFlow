import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync,readFileSync,mkdirSync,mkdtempSync,writeFileSync,readdirSync} from 'node:fs'
import {homedir,release} from 'node:os'
import {join} from 'node:path'
import process from 'node:process'
import {isDeepStrictEqual} from 'node:util'
import {URL} from 'node:url'

const registry='https://registry.npmjs.org/'
const exact=/^\d+\.\d+\.\d+$/
const read=file=>JSON.parse(readFileSync(file,'utf8'))
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex')

export function inspect(pkg,lock,installed){
 const problems=[],inventory=[],root=lock.packages['']
 if(lock.lockfileVersion!==3||root?.version!==pkg.version||root?.name!==pkg.name)problems.push('lock root')
 for(const field of ['dependencies','devDependencies','optionalDependencies','peerDependencies']){
  if(!isDeepStrictEqual(root?.[field],pkg[field]))problems.push(field)
  for(const [name,v] of Object.entries(pkg[field]??{})){
   if(!exact.test(v)||lock.packages['node_modules/'+name]?.version!==v)problems.push('pin '+name)
  }
 }
 for(const [path,p] of Object.entries(lock.packages)){
  if(!path)continue
  if(!/^(?:node_modules\/(?:@[\w.-]+\/)?[\w.-]+\/?)+$/.test(path)||path.split('/').some(s=>s==='.'||s==='..')){
   problems.push('invalid path')
   continue
  }
  const name=path.split('node_modules/').at(-1)
  let url
  try{url=new URL(p.resolved)}catch{ /* no registry provenance */ }
  if(!url||url.origin+'/'!==registry||url.username||url.password||url.search||url.hash||
    url.pathname!=='/'+name+'/-/'+name.split('/').at(-1)+'-'+p.version+'.tgz'||p.link||
    !/^sha512-[A-Za-z0-9+/]{86}==$/.test(p.integrity??''))problems.push('source '+path)
  const local=installed(path)
  const declared=path==='node_modules/'+name?(pkg.dependencies?.[name]??pkg.devDependencies?.[name]):undefined
  if(local?(local.version!==p.version||local.name!==name):(!p.optional||declared))problems.push('installed '+path)
  const scripts=Object.fromEntries(Object.entries(local?.scripts??{}).filter(([k])=>['preinstall','install','postinstall'].includes(k)))
  const policy=pkg.allowScripts?.[name]
  inventory.push({path,name,declared,locked:p.version,actual:local?.version??null,dev:!!p.dev,optional:!!p.optional,
   peer:!!p.peer,peers:p.peerDependencies,dependencies:p.dependencies,optionals:p.optionalDependencies,
   os:p.os,cpu:p.cpu,engines:p.engines,deprecated:p.deprecated,source:p.resolved,integrity:p.integrity,
   hasInstallScript:!!p.hasInstallScript,scripts,policy,needsReview:!!local&&(p.hasInstallScript||Object.keys(scripts).length>0)&&policy!==false})
 }
 return {inventory,problems}
}

const levels=['info','low','moderate','high','critical']
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
export function auditState(result){
 const counts=result?.data?.metadata?.vulnerabilities
 const items=result?.data?.vulnerabilities
 if(!record(counts)||!record(items)||result.error||Object.hasOwn(result.data,'error')||
    Object.keys(counts).length!==levels.length+1||
    ![...levels,'total'].every(k=>Number.isSafeInteger(counts[k])&&counts[k]>=0)||
    levels.reduce((sum,k)=>sum+counts[k],0)!==counts.total||
    counts.total!==Object.keys(items).length||result.code!==(counts.total?1:0))return 'UNVERIFIED'
 const observed=Object.fromEntries(levels.map(k=>[k,0]))
 for(const item of Object.values(items)){
  if(!record(item)||!levels.includes(item.severity))return 'UNVERIFIED'
  observed[item.severity]++
 }
 if(levels.some(k=>observed[k]!==counts[k]))return 'UNVERIFIED'
 return counts.total?'ADVISORIES':'CLEAR'
}

export function auditEnv(env){
 const clean=Object.fromEntries(Object.entries(env).filter(([key])=>
  !/^(node_env|npm_config_(include|omit|production|only|also|dev|optional|audit_level))$/i.test(key.replaceAll('-','_'))))
 return {...clean,NODE_ENV:'development'}
}

export function scopeArgs(production){
 return ['--include=prod','--include=optional','--include=peer',production?'--omit=dev':'--include=dev']
}

export function scopeVerified(pkg,production,tree){
 const expected=production?pkg.dependencies:{...pkg.dependencies,...pkg.devDependencies}
 const roots=tree?.data?.dependencies
 return tree?.code===0&&record(roots)&&!tree.data.problems?.length&&
  Object.keys(pkg.devDependencies).some(k=>!Object.hasOwn(pkg.dependencies,k))&&
  isDeepStrictEqual(Object.keys(roots).sort(),Object.keys(expected).sort())&&
  Object.entries(expected).every(([k,v])=>roots[k]?.version===v)
}

export function decision({tree,online,audits,versions,review}){
 if(!tree)return 'BLOCKED'
 if(!online)return 'OFFLINE'
 if(!versions||audits.length!==2||!audits.every(a=>['ADVISORIES','CLEAR'].includes(a)))return 'UNVERIFIED'
 return review||audits.includes('ADVISORIES')?'REVIEW':'CLEAR'
}

function main(){
 const mode=process.argv[2]??'offline'
 if(!['offline','online','release'].includes(mode)||!process.env.npm_execpath)throw Error('Use npm run deps:audit -- offline|online|release')
 const base=join(homedir(),'DayFlowDependencyAudits')
 mkdirSync(base,{recursive:true})
 const dir=mkdtempSync(join(base,'run-'))
 const save=(name,value)=>writeFileSync(join(dir,name+'.json'),JSON.stringify(value,null,2))
 const env=auditEnv(process.env)
 function npm(key,args){
  const r=spawnSync(process.execPath,[process.env.npm_execpath,...args,'--json','--no-fund','--ignore-scripts',
   '--fetch-retries=1','--fetch-timeout=20000'],{env,encoding:'utf8',timeout:120000,maxBuffer:32*1024*1024})
  let data
  try{data=JSON.parse(r.stdout)}catch{ /* retain raw failure locally */ }
  save(key,{code:r.status,data,raw:data===undefined?r.stdout:undefined,stderr:r.stderr,error:r.error?.code})
  return {code:r.status,data}
 }
 const pkg=read('package.json'),lock=read('package-lock.json')
 const {inventory,problems}=inspect(pkg,lock,path=>existsSync(path+'/package.json')?read(path+'/package.json'):null)
 const tree=npm('tree',['ls','--all','--offline',...scopeArgs(false)])
 if(tree.code!==0||!tree.data?.dependencies||tree.data.problems?.length)problems.push('npm ls')
 const binaries=[]
 for(const {path,actual} of inventory){
  if(!actual)continue
  for(const file of readdirSync(path,{recursive:true})){
   if(file.endsWith('.node')&&!file.includes('node_modules'))binaries.push({path,file,sha256:hash(join(path,file))})
  }
 }
 const exe='node_modules/electron/dist/electron.exe',addon='node_modules/better-sqlite3/prebuilds/win32-x64.node'
 const runtime=existsSync(exe)&&existsSync(addon)&&existsSync('node_modules/electron/dist/version')&&
  readFileSync('node_modules/electron/dist/version','utf8').trim().replace(/^v/,'')===pkg.devDependencies.electron
 if(mode==='release'&&!runtime)problems.push('Windows runtime missing or mismatched')
 const online=mode!=='offline'
 const direct={...pkg.dependencies,...pkg.devDependencies}
 let versions=false
 const audits=[]
 // Never persist the npm configuration. Reject scoped mirrors and insecure TLS.
 const config=spawnSync(process.execPath,[process.env.npm_execpath,'config','list','--json','--offline'],{env,encoding:'utf8'})
 let trusted=false
 if(config.status===0){
  let settings
  try{settings=JSON.parse(config.stdout)??{}}catch{settings={}}
  trusted=settings.registry===registry&&settings['strict-ssl']===true&&
   Object.entries(settings).every(([k,v])=>!k.endsWith(':registry')||v===registry)
  if(settings['dangerously-allow-all-scripts'])problems.push('global script bypass')
 }
 if(online&&trusted&&!problems.length){
  for(const key of ['full','production']){
   const production=key==='production',args=scopeArgs(production)
   const roots=npm(key+'-roots',['ls','--depth=0','--offline',...args])
   const verified=scopeVerified(pkg,production,roots)
   save(key+'-scope',{args,verified})
   audits.push(verified?auditState(npm(key,['audit',...args,'--audit-level=info','--registry='+registry])):'UNVERIFIED')
  }
  const out=npm('outdated',['outdated','--all','--long','--registry='+registry])
  versions=[0,1].includes(out.code)&&!!out.data&&!out.data.error&&(out.code===0||Object.keys(out.data).length>0)
  for(const [index,[name,version]] of Object.entries(direct).entries()){
   const result=npm('available-'+index,['view',name+'@^'+version,'version','--registry='+registry])
   const list=[result.data].flat()
   const row=inventory.find(r=>r.path==='node_modules/'+name)
   row.latest=[out.data?.[name]].flat()[0]?.latest??(versions?version:null)
   row.compatible=result.code===0&&list.every(v=>exact.test(v))?
    list.sort((a,b)=>a.localeCompare(b,'en',{numeric:true})).at(-1):null
   if(!row.compatible)versions=false
  }
 }
 const groups=Object.groupBy(inventory,r=>r.name)
 const duplicates=Object.fromEntries(Object.entries(groups).filter(([,rows])=>rows.length>1).map(([name,rows])=>[name,rows.map(r=>r.locked)]))
 save('inventory',{inventory,duplicates,binaries,problems,runtime,exeHash:existsSync(exe)?hash(exe):null,
  node:process.version,os:release(),arch:process.arch,lock:hash('package-lock.json'),scripts:pkg.allowScripts})
 const review=inventory.some(r=>r.needsReview)||mode==='release'
 const state=decision({tree:!problems.length,online,audits,versions,review})
 const summary={date:new Date().toISOString(),mode,state,locked:inventory.length,installed:inventory.filter(r=>r.actual).length,
  problems:problems.length,registry:trusted?'public npm':'unverified',full:audits[0]??'NOT_RUN',production:audits[1]??'NOT_RUN',
  versions:versions?'VERIFIED':'NOT_VERIFIED',scriptReview:inventory.filter(r=>r.needsReview).length,
  runtimePresent:runtime,releaseRequiresManualReview:mode==='release'}
 save('summary',summary)
 process.stdout.write(JSON.stringify(summary)+'\nPrivate report: '+dir+'\n')
 process.exitCode=['BLOCKED','UNVERIFIED'].includes(state)?2:state==='REVIEW'?1:0
}
if(import.meta.main)main()
