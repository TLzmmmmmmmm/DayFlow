import {bounds,localText} from '../../src/shared/civil'

// Test and Preview only. A real startup rollover moves the unfinished ordinary task.
export function historyFixture(date:string){
  const midnight=bounds(date).startMin
  const at=(offset:number,clock=0)=>midnight+offset*1440+clock
  const day=(offset:number)=>localText(at(offset)).slice(0,10)
  const id=(n:number)=>'43000000-0000-4000-8000-'+String(n).padStart(12,'0')
  const daily='[1,2,3,4,5,6,7]'
  return `BEGIN IMMEDIATE;
    INSERT INTO events VALUES
    ('${id(1)}','Design kickoff',${at(-30,540)},${at(-30,585)},2,1,'',1,1),
    ('${id(2)}','Studio review',${at(-7,615)},${at(-7,660)},4,0,'',1,1),
    ('${id(3)}','Ends at midnight',${at(-1,1380)},${at(0)},6,1,'',1,1),
    ('${id(4)}','Overnight train',${at(-1,1393)},${at(0,120)},1,0,'',1,1),
    ('${id(5)}','Project studio',${at(0,600)},${at(0,690)},5,0,'',1,1),
    ('${id(6)}','Team lunch',${at(1,720)},${at(1,780)},4,1,'',1,1),
    ('${id(7)}','Moved walk',${at(1,960)},${at(1,985)},3,0,'',1,1);
    INSERT INTO series(id,first,duration,days,title,notes,colorKey,createdAtMs,stop) VALUES
    ('${id(8)}',${at(-7,510)},25,'${daily}','Morning walk','',3,1,NULL),
    ('${id(9)}',${at(-30,720)},40,'${daily}','Past workshop','',2,1,${at(-27)});
    INSERT INTO occurrence_state VALUES ('${id(8)}',${at(-2,510)},'excluded',1),('${id(8)}',${at(1,510)},'done',1);
    INSERT INTO event_origins VALUES ('${id(7)}','${id(8)}',${at(-2,510)});
    INSERT INTO tasks VALUES
    ('${id(11)}','Archive notes','${day(-30)}','${day(-30)}',0,1),
    ('${id(12)}','Send brief','${day(-7)}','${day(-7)}',0,1),
    ('${id(13)}','Pack bag','${day(-1)}','${day(-1)}',0,1),
    ('${id(14)}','Carried forward','${day(-7)}','${day(-1)}',1,0),
    ('${id(15)}','Sketch ideas','${date}','${date}',0,0),
    ('${id(16)}','Book tickets','${day(1)}','${day(1)}',0,1);
    INSERT INTO task_series(id,first,original,stop) VALUES
    ('${id(17)}',${at(-7)},'${day(-7)}',NULL),('${id(18)}',${at(-30)},'${day(-30)}',${at(-27)});
    INSERT INTO task_rules VALUES ('${id(17)}',${at(-7)},'${daily}','Daily reading'),
      ('${id(18)}',${at(-30)},'${daily}','Past exercises');
    INSERT INTO task_state VALUES ('${id(17)}',${at(1)},'done',NULL,NULL);
    COMMIT;`
}
