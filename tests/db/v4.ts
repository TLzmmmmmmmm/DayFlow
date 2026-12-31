import {join} from 'node:path'
import {readFileSync,copyFileSync} from 'node:fs'
import Database from 'better-sqlite3'
import assert from 'node:assert/strict'
import {openDatabase} from '../../src/main/db/connection'

export function verifyFour(dir:string){
 const path=join(dir,'r4.sqlite'),bak=path+'.v3'
 let db=new Database(path)
 db.exec(readFileSync('tests/db/v2-schema.sql','utf8').replaceAll('\r\n','\n'))
 db.exec(`
CREATE TABLE series (
  id TEXT PRIMARY KEY NOT NULL,
  first INTEGER NOT NULL,
  duration INTEGER NOT NULL CHECK(duration>0),
  days TEXT NOT NULL,
  title TEXT NOT NULL,
  notes TEXT NOT NULL,
  colorKey INTEGER NOT NULL CHECK(colorKey BETWEEN 0 AND 11),
  createdAtMs INTEGER NOT NULL,
  stop INTEGER,
  revision INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE occurrence_state (
  series_id TEXT NOT NULL REFERENCES series(id),
  start INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('excluded','done','open')),
  stamp INTEGER NOT NULL,
  PRIMARY KEY(series_id,start)
);

 PRAGMA user_version=3;
 INSERT INTO tasks VALUES('a','Routine','2026-01-01','2027-01-05',3,1);
 INSERT INTO events VALUES('e','Gym',1,75,9,1,'notes',3,5);
 INSERT INTO series VALUES('s',540,3300,'[4]','Lab','plan',6,1,NULL,4);
 INSERT INTO occurrence_state VALUES('s',540,'done',3);
 INSERT INTO goals VALUES('g','Ship');
 INSERT INTO goal_steps VALUES('p','g','Test',1,32);
 INSERT INTO settings VALUES('personalPlanningPreferences','"early"');`)
 const rows=()=>['tasks','events','series','occurrence_state','goals','goal_steps','settings'].map(t=>{
   const columns=t==='series'?'id,first,duration,days,title,notes,colorKey,createdAtMs,stop,revision':'*'
   return db.prepare('SELECT '+columns+' FROM '+t).all()
 })
 const old=rows()
 db.close()
 copyFileSync(path,bak)
 db=new Database(path)
 db.exec('CREATE TABLE task_order(x)')
 db.close()
 assert.throws(()=>openDatabase(path))
 db=new Database(path)
 assert.equal(db.pragma('user_version',{simple:true}),3)
 assert.deepEqual(rows(),old)
 assert.equal(db.prepare("SELECT name FROM sqlite_schema WHERE name='event_rules'").get(),undefined)
 db.exec('DROP TABLE task_order')
 db.close()
 for(const f of [path,path,bak]){
   db=f===bak?new Database(f,{readonly:true}):openDatabase(f)
   assert.equal(db.pragma('user_version',{simple:true}),f===bak?3:6)
   assert.deepEqual(rows(),old)
   if(f!==bak)assert.deepEqual(db.prepare('SELECT deleted_on FROM series').all(),[{deleted_on:null}])
   assert.equal(db.pragma('integrity_check',{simple:true}),'ok')
   assert.deepEqual(db.pragma('foreign_key_check'),[])
   db.close()
 }
 console.log('R4 D01 migration rollback restart and V3 backup OK')
}
