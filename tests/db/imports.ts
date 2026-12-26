import {compare} from '../../src/shared/quick-input'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {openDatabase} from '../../src/main/db/connection'
import {Imports} from '../../src/main/services/imports'

export function verifyImports(dir:string){
 const path=join(dir,'imports.sqlite')
 const db=openDatabase(path),other=openDatabase(path)
 const service=new Imports(db),peer=new Imports(other)
 const date='2028-01-02\n'
 const raw=date+Array.from({length:8},(_,i)=>i+':00-'+i+':45 A'+i).join('\n')
 const count=()=>db.prepare('SELECT count(*) FROM events').pluck().get()
 const token=service.inspect(raw).token
 for(const suffix of ['+1','+ 1','+1.5 Gym','+1d Gym','+0 Gym']){
   const invalid=date+'8:00-8:30 Valid\n09:00-11:00 '+suffix
   assert.throws(()=>service.inspect(invalid))
   assert.throws(()=>service.commit(invalid,token,{}))
   assert.equal(count(),0)
 }
 db.exec("CREATE TRIGGER fail7 BEFORE INSERT ON events WHEN NEW.title='A6' BEGIN SELECT RAISE(ABORT,'fail7'); END")
 assert.throws(()=>service.commit(raw,token,{}),/fail7/)
 assert.equal(count(),0)
 db.exec('DROP TRIGGER fail7')
 assert.equal(service.commit(raw,token,{}).created,8)
 assert.equal(service.commit(raw,token,{}).status,'stale')
 assert.equal(service.commit(raw,service.inspect(raw).token,{}).duplicates,8)
 assert.equal(count(),8)
 const draft=date+'09:00-10:00 X\n9:00-10:00 x'
 const before=service.inspect(draft)
 const rival=date+'9:30-11:00 Y'
 peer.commit(rival,peer.inspect(rival).token,{})
 assert.equal(service.commit(draft,before.token,{2:{basis:'old',action:'create'}}).status,'stale')
 const fresh=service.inspect(draft)
 const one=compare(fresh.rows,fresh.existing,{},fresh.token).conflicts[0]
 const skip={2:{basis:one.basis,action:'skip' as const}}
 assert.equal(service.commit(draft,fresh.token,skip).status,'pending')
 const two=compare(fresh.rows,fresh.existing,skip,fresh.token).conflicts[1]
 assert.equal(service.commit(draft,fresh.token,{...skip,3:{basis:one.basis,action:'create'}}).status,'pending')
 assert.equal(count(),9)
 assert.equal(service.commit(draft,fresh.token,{...skip,3:{basis:two.basis,action:'create'}}).created,1)
 assert.equal(count(),10)
 assert.throws(()=>service.inspect(raw+'\nBad'))
 assert.equal(db.pragma('user_version',{simple:true}),3)
 assert.deepEqual(db.pragma('foreign_key_check'),[])
 assert.equal(db.pragma('integrity_check',{simple:true}),'ok')
 db.close()
 other.close()
 const reopened=openDatabase(path)
 assert.equal(reopened.prepare('SELECT count(*) FROM events').pluck().get(),10)
 reopened.close()
}
