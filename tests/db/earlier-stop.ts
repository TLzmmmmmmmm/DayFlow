import assert from 'node:assert/strict'
import {join} from 'node:path'
import {bounds,today} from '../../src/shared/civil'
import {openDatabase} from '../../src/main/db/connection'
import {PlanningService} from '../../src/main/services/planning-service'
import {EventConflict} from '../../src/main/db/series'
import type {ScheduleEvent} from '../../src/shared/schedule'
import type {SeriesCommand} from '../../src/shared/schemas'

export function verifyEarlierStop(dir:string){
  const file=join(dir,'earlier.sqlite')
  const date=today(),base=bounds(date).startMin
  for(const duration of [120,1560,3300]){
    const title='Long '+duration
    const at=(n:number)=>base+n*1440+1380
    let db=openDatabase(file)
    let service=new PlanningService(db)
    const run=(command:SeriesCommand)=>service.write(s=>s.events.series(command))
    const get=(i:number)=>service.lists.events.list(at(i),at(i)+1).find(e=>e.title===title&&e.startMin===at(i))
    const stop=(seed:ScheduleEvent)=>run({action:'stop',seed,date})
    const toggle=(i:number,done:boolean)=>run({action:'complete',seed:get(i)!,done})
    const draft={title,startMin:at(-4),endMin:at(-4)+duration,notes:'test'}
    const key=run({action:'repeat',draft,days:[1,2,3,4,5,6,7]})!.id.split('@')[0]
    const boundary=()=>db.prepare('SELECT stop,revision FROM series WHERE id=?').get(key)
    toggle(15,true)
    toggle(7,true)
    toggle(9,true)
    toggle(9,false)
    run({action:'delete',seed:get(3)!})
    const detached=run({action:'edit',seed:get(6)!,draft:{...draft,startMin:at(6),endMin:at(6)+duration,notes:'independent'}})
    stop(get(12)!)
    assert.equal(get(13),undefined)
    toggle(15,false)
    const stale=get(4)!
    db.exec("CREATE TRIGGER fault BEFORE UPDATE ON series BEGIN SELECT RAISE(ABORT,'fault'); END")
    assert.throws(()=>stop(get(8)!),/fault/)
    assert.deepEqual(boundary(),{stop:base+13*1440,revision:1})
    assert.equal(db.prepare("SELECT status FROM occurrence_state WHERE series_id=? AND start=?").pluck().get(key,at(9)),'open')
    db.exec('DROP TRIGGER fault')
    const other=openDatabase(file)
    try{
      const competing=new PlanningService(other)
      competing.write(s=>s.events.series({action:'stop',seed:get(8)!,date}))
      assert.throws(()=>stop(stale),EventConflict)
    }finally{other.close()}
    assert.equal(get(9),undefined)
    assert.equal(get(15)?.completed,false)
    assert.throws(()=>stop(get(15)!),EventConflict)
    assert.throws(()=>stop(get(8)!),EventConflict)
    stop(get(5)!)
    assert.equal(get(7)?.completed,true)
    assert.equal(get(15)?.completed,false)
    stop(get(1)!)
    assert.equal(get(2),undefined)
    assert.equal(get(3),undefined)
    assert.equal(get(6)?.id,detached?.id)
    stop(get(-2)!)
    assert.deepEqual(boundary(),{stop:base,revision:5})
    assert.throws(()=>stop(get(-1)!),EventConflict)
    db.close()
    db=openDatabase(file)
    service=new PlanningService(db)
    assert.deepEqual(boundary(),{stop:base,revision:5})
    assert.equal(get(-1)?.endMin,at(-1)+duration)
    assert.equal(get(0),undefined)
    assert.equal(get(3),undefined)
    assert.deepEqual(get(6),detached)
    assert.equal(get(7)?.completed,true)
    assert.equal(get(15)?.completed,false)
    assert.equal(db.pragma('user_version',{simple:true}),3)
    assert.equal(db.pragma('integrity_check',{simple:true}),'ok')
    assert.deepEqual(db.pragma('foreign_key_check'),[])
    db.close()
    console.log('V113-R01: repeated cutoff, concurrency, rollback and restart',duration)
  }
}
