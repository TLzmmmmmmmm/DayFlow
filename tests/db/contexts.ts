import assert from 'node:assert/strict'
import {join} from 'node:path'
import {openDatabase} from '../../src/main/db/connection'
import {Contexts} from '../../src/main/services/contexts'
import {bounds} from '../../src/shared/civil'
import {Imports} from '../../src/main/services/imports'

export function verifyContext(dir:string){
 const file=join(dir,'context.sqlite')
 const db=openDatabase(file),day='2027-01-06',from='2027-01-07',to=from
 const c=new Contexts(db),start=bounds(day).startMin+540
 db.prepare("INSERT INTO series(id,first,duration,days,title,notes,colorKey,createdAtMs,stop,revision,deleted_on) VALUES ('s',?,1560,'[1,2,3,4,5,6,7]',?,'private notes sentinel 114',1,0,NULL,1,NULL)").run(start,'实验 {{format}}')
 db.exec("INSERT INTO tasks VALUES ('a','Same','2027-01-05','2027-01-06',1,0),('b','Same','2027-01-06','2027-01-06',2,0),('c','Done','2027-01-07','2027-01-07',3,1)")
 const goal='12345678-1234-4123-a123-123456789000'
 db.prepare("INSERT INTO goals VALUES (?, 'Goal')").run(goal)
 db.prepare("INSERT INTO goal_steps VALUES ('s',?,'private step',0,1),('t',?,'next step',1,NULL)").run(goal,goal)
 const planning={from,to,notes:false,purpose:'planning' as const}
 assert.equal(c.get(),'')
 c.save('偏好\n{{data}}')
 const wide={...planning,to:'2099-01-01'}
 assert.throws(()=>c.build(wide,day),/Too many/)
 assert.throws(()=>new Imports(db).inspect(from+'\n9:00-11:00+25000 Long'),/Too many/)
 const data=c.build(planning,day)
 assert.equal(data.counts.events,2)
 assert.equal(data.counts.candidates,2)
 assert.equal(data.counts.tasks,0)
 assert.match(data.text,/偏好\\n\{\{data\}\}/)
 assert.match(data.text,/实验 \{\{format\}\}/)
 assert.match(data.text,/2027-01-06 09:00/)
 assert.match(data.text,/next step/)
 assert.doesNotMatch(data.text,/private|Done|12345678/)
 const both=c.build({...planning,from:day},day)
 assert.equal(both.counts.events,2)
 assert.equal(both.counts.tasks,2)
 assert.equal(both.counts.candidates,0)
 assert.equal(c.build({...planning,from:'2027-01-01',to:'2027-01-01'},day).counts.candidates,0)
 const google=c.build({...planning,purpose:'calendar',notes:true},day)
 assert.match(google.text,/private notes sentinel 114/)
 assert.doesNotMatch(google.text,/Same|preferred|偏好|private step|"completed"|Goal/)
 const analysis=c.build({...planning,purpose:'analysis'},day)
 assert.match(analysis.text,/private step/)
 assert.match(analysis.text,/Done/)
 assert.doesNotMatch(analysis.text,/偏好|private notes sentinel 114/)
 assert.doesNotMatch(analysis.text.split('Review data:\n')[1],/"notes"|"preferences"/)
 const importer=new Imports(db)
 const raw=from+'\n9:00-11:00+1 实验 {{format}}'
 assert.equal(importer.commit(raw,importer.inspect(raw).token,{}).duplicates,1)
 db.prepare("UPDATE series SET stop=?").run(start+1440)
 db.prepare("INSERT INTO occurrence_state VALUES ('s',?,'open',2),('s',?,'excluded',3)").run(start+1440,start)
 assert.equal(c.build(planning,day).counts.events,1)
 db.exec("UPDATE occurrence_state SET status='excluded'")
 assert.equal(c.build(planning,day).counts.events,0)
 db.close()
 const again=openDatabase(file),saved=new Contexts(again)
 assert.equal(saved.get(),'偏好\n{{data}}')
 saved.save('')
 assert.equal(saved.get(),'')
 again.exec('DROP TABLE settings')
 assert.doesNotThrow(()=>saved.build({...planning,purpose:'calendar'},day))
 assert.throws(()=>saved.build(planning,day))
 again.close()
}
