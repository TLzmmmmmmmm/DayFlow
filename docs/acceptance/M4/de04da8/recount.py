from pathlib import Path
import json
def read(p):return p.read_text(encoding='utf8')
import datetime,collections
d=Path("docs/acceptance/M4/de04da8")
def local(ms):return datetime.datetime.fromtimestamp(ms/1000).strftime('%H:%M')
result={}
for group in ('repeat','control'):
 counts=collections.Counter()
 failures=[]
 for p in sorted((d/group).glob('*.json')):
  data=json.loads(read(p))
  counts['files']+=1
  events=[r for r in data['trace'] if r['name'] in ('eventDrop','eventResize')]
  updates=[r for r in data['calls'] if r['channel']=='events:update']
  expected=(['b10:00-12:00','a09:00-10:00','b10:00-11:00','a09:45-10:00'] if 'adjacent' in p.name else
  ['b10:00-12:00','b10:00-11:00'] if 'M3-R07' in p.name else
  ['a09:30-11:00','a09:00-11:00','a09:00-10:30','a09:00-11:00','a14:00-16:00','a14:00-15:30','a15:15-15:30'])
  actual=[r['id'][0]+local(r['start'])+'-'+local(r['end']) for r in events]
  extra=[t for t in data['trace'] if t['name']=='mousemove' and t['buttons']==0]
  if extra or actual!=expected:
   assert p.with_suffix('').is_dir() and extra and actual==expected[:len(actual)]
   failures.append(dict(file=p.name,unpressed=len(extra),actual=actual,expected=expected))
   counts['missed' if actual!=expected else 'traceOnly']+=1
  for row in data['rows']:
   labels=[r[2] for r in data['times'] if r[1]==row['id']]
   assert labels==[local(row['start_at_ms'])+' – '+local(row['end_at_ms'])]*2
   counts['dbAndBothViews']+=1
  assert len(updates)==len(events)
  for update,event in zip(updates,events):
   assert update['ok'] and update['args']==[event['id'],dict(startAtMs=event['start'],endAtMs=event['end'])]
   counts[event['name']]+=1
   counts['events:update']+=1
  for r in data['trace']:
   if r['name']=='mousedown' and 'fc-event-resizer' in r['target']:counts['handleDown']+=1
   if r['name'] in ['eventResizeStart','eventResizeStop']:counts[r['name']]+=1
  for key in set(r['id'] for r in events):
   last=[r for r in events if r['id']==key][-1]
   row=next(r for r in data['rows'] if r['id']==key)
   assert [last['start'],last['end']]==[row['start_at_ms'],row['end_at_ms']]
   assert [r[2] for r in data['times'] if r[1]==key]==[local(last['start'])+' – '+local(last['end'])]*2
   counts['finalRowsAndBothViews']+=1
 print(group,counts)
 assert counts['files']==40
 result[group]=dict(counts=counts,failures=failures)
assert result==json.loads(read(d/'gesture-totals.json'))['groups']
