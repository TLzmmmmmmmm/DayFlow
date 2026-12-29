import {SeriesEnds,EndField} from './SeriesEnds'
import {checkEnd} from '../../shared/end-date'
import {ScopeDialog} from './ScopeDialog'
import {sameEvent,hasMatch,type Choice} from '../../shared/following'
import {Weekdays} from './Weekdays'
import {earlierStop,labels,ruleText,weekday} from '../../shared/recurrence'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useComposition } from '../hooks/useShortcuts'
import { parseMinute, localText } from '../../shared/civil'
import { DateTime } from 'luxon'
import type { ScheduleEvent } from '../../shared/schedule'
import type { Planning } from '../hooks/usePlanning'

export type EditorSeed = {item:ScheduleEvent} | {start:string,end?:string,defaultMinutes:30|60}
const format = "yyyy-MM-dd'T'HH:mm"
function later(local:string,minutes:number) {
  return local ? DateTime.fromISO(local,{zone:'utc'}).plus({minutes}).toFormat(format) : ''
}

type Props = {seed:EditorSeed,planning:Planning,close:()=>void}

export function EventEditor({seed,planning,close}:Props) {
  const ime = useComposition()
  const item = 'item' in seed ? seed.item : undefined
  const initial = 'start' in seed ? seed.start : localText(seed.item.startMin)
  const [start,setStart] = useState(initial)
  const [end,setEnd] = useState('start' in seed ? seed.end ?? later(initial,seed.defaultMinutes) : localText(seed.item.endMin))
  const follow = useRef('start' in seed && !seed.end)
  const [title,setTitle] = useState(item?.title ?? '')
  const [notes,setNotes] = useState(item?.notes ?? '')
  const [attempted,setAttempted] = useState(false)
  const [storageError,setStorageError] = useState('')
  const [saving,setSaving] = useState(false)
  const busy = useRef(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    input.current!.select()
    return () => el.close()
  },[])

  const startMin=parseMinute(start)
  const endMin=parseMinute(end)
  const [until,limit]=useState('')
  const [days,setDays]=useState<number[]>(item?.repeat?.days??[])
  const [ends,manage]=useState(false)
 const [following,scope]=useState(false)
  const changedDays=!!item?.repeat&&days.join()!==item.repeat.days.join()
  const [confirmDate,setConfirmDate]=useState('')
  const [checkedDate,setCheckedDate]=useState<string>()
  const boundary=item?.repeat?.stop
  useEffect(()=>{
    if(!item?.repeat)return
    let active=true
    const failed=()=>{if(active)setStorageError('Cannot check the current day. Reopen this event.')}
    void window.dayflow['events:today']().then(r=>{
      if(!r.ok){failed();return}
      if(active)setCheckedDate(r.data)
    },failed)
    return ()=>{active=false}
  },[boundary,item])
  const [asking,ask]=useState(false)
  const next=item?.repeat?.next
  const originalDay=item&&Math.floor(item.startMin/1440)*1440
  const canFollow=item?.repeat&&!item.repeat.singleOnly&&checkedDate&&initial.slice(0,10)>=checkedDate&&
    (boundary==null||item.startMin<boundary)
  const canShorten=(day:string)=>item?.repeat&&!item.repeat.deleted&&earlierStop(item.startMin,day,item.repeat.stop)!==null
  async function stop(){
    if(!item||busy.current)return
    if(changedDays||title!==item.title||notes!==item.notes||start!==initial||end!==localText(item.endMin)){
      setStorageError('Save or discard your edits before stopping the series.')
      return
    }
    busy.current=true
    setSaving(true)
    setStorageError('')
    try{
      const clock=await window.dayflow['events:today']()
      if(!clock.ok){setStorageError(clock.error.message);return}
      setCheckedDate(clock.data)
      if(!canShorten(clock.data)){setConfirmDate('');return}
      if(clock.data!==confirmDate){setConfirmDate(clock.data);return}
      const result=await planning.series({action:'stop',date:confirmDate,seed:item})
      if(result.ok)close()
      else {planning.dismiss();setStorageError(result.error.message)}
    }catch{setStorageError('Cannot check the current day. Retry.')}finally{busy.current=false;setSaving(false)}
  }
  function cancel(){
    if(busy.current)return
    if(confirmDate){setConfirmDate('');setStorageError('')}
    else close()
  }
  function validate(){
    if(following&&(!canFollow||start.slice(0,10)!==initial.slice(0,10)))return 'Keep the original start date to change following events.'
    if(following&&!days.length)return 'Choose at least one weekday.'
    if (!title.trim()) return 'Enter an event title.'
    if(startMin===undefined || endMin===undefined) return 'Enter valid start and end dates and times.'
    if(!item?.repeat&&days.length&&until&&checkEnd(until,startMin,days))return checkEnd(until,startMin,days)
    if (startMin >= endMin) return 'End must be later than start.'
    return ''
  }
  const validation = validate()
  async function submit(remove = false,choice?:Choice) {
    if (busy.current) return
    if (!remove && validation) {
      setAttempted(true)
      if (!title.trim()) input.current?.focus()
      return
    }
    if(!remove&&item?.repeat){
      if(sameEvent(item,{title,notes,startMin:startMin!,endMin:endMin!},following?days:undefined)){close();return}
      if(following&&next!==undefined&&!choice){ask(true);return}
    }
    ask(false)
    busy.current = true
    setSaving(true)
    const result = remove && item
      ? await planning.deleteEvent(item.id,item)
      : following&&checkedDate&&item?.repeat
        ? await planning.series({action:'following',...(choice?{choice}:{}),seed:item,date:checkedDate,days,draft:{title:title.trim(),startMin:startMin!,endMin:endMin!,notes}})
        : await planning.saveEvent({title:title.trim(),startMin:startMin!,endMin:endMin!,notes},item,item?.repeat?[]:days,until)
    busy.current = false
    setSaving(false)
    if (result.ok) {
      planning.calendar.setSelected(result.data?.id)
      close()
    } else {
      planning.dismiss()
      setStorageError(remove && !item?.repeat && result.error.code==='EVENT_CONFLICT'
        ? 'Event changed or was removed. Copy your draft and reopen to review before deleting.'
        : result.error.message)
      input.current?.focus()
    }
  }

  return <dialog {...ime.handlers} className="event-editor" ref={dialog} aria-labelledby="editor-heading"
    onCancel={e => { e.preventDefault(); cancel() }}
    onKeyDown={e => {
      if(confirmDate)return
      if (ime.composing(e.nativeEvent)) {
        if (e.key === 'Escape') e.preventDefault()
        return
      }
      if (e.key === 'Enter' && !e.shiftKey && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        if (!e.repeat) void submit()
      }
    }}>
    {confirmDate?<div className="stop-confirm">
      <h2 id="editor-heading">Stop repeating?</h2>
      <p>{initial.slice(0,10)<confirmDate
        ?'Remove unfinished occurrences starting today? Past, completed and individually edited events will stay.'
        :'Keep this occurrence and earlier ones. Remove later unfinished occurrences? Completed and individually edited events will stay.'}</p>
      {storageError&&<p role="alert">{storageError}</p>}
      <div className="editor-actions">
        <button disabled={saving} onClick={cancel} autoFocus>Cancel</button>
        <button disabled={saving} className="save-event" onClick={stop}>Stop repeating</button>
      </div>
    </div>:<>
    <header><h2 id="editor-heading">{item ? 'Edit event' : 'New event'}</h2>
      <button aria-label="Close editor" disabled={saving} onClick={close}>×</button>
    </header>
    <label className="event-title">Title
      <input ref={input} value={title} placeholder="What’s planned?" readOnly={saving}
        onChange={e => setTitle(e.target.value)}/>
    </label>
    <div className="event-times">
      <label>Start<input type="datetime-local" value={start} readOnly={saving}
        onChange={e => { setStart(e.target.value); if (follow.current && 'start' in seed) setEnd(later(e.target.value,seed.defaultMinutes)) }}/></label>
      <label>End<input type="datetime-local" value={end} readOnly={saving}
        onChange={e => { follow.current = false; setEnd(e.target.value) }}/></label>
    </div>
    {item?.repeat?<><div className="repeat-summary">
      <span>{ruleText(item.repeat.days,item.repeat.stop)}</span>
      {!item.repeat.singleOnly&&<button className="end-link" disabled={saving} onClick={()=>{
        if(changedDays||title!==item.title||notes!==item.notes||start!==initial||end!==localText(item.endMin)){
          setStorageError('Save or discard your edits before changing the end date.');return
        }
        setStorageError('');manage(true)
      }}>End date</button>}
      {checkedDate&&!canShorten(checkedDate)?<small>Stopped</small>:
        <button disabled={saving||(boundary!=null&&!checkedDate)} onClick={stop}>Stop repeating</button>}
    </div>
    {canFollow&&<>
      <div className="weekdays" role="group" aria-label="Apply changes to">
        <button disabled={saving||changedDays} aria-pressed={!following} onClick={()=>scope(false)}>This event</button>
        <button disabled={saving} aria-pressed={following} onClick={()=>scope(true)}>This and following events</button>
      </div>
      {following&&<>
        <Weekdays days={days} set={setDays} disabled={saving}/>
        <small>{changedDays?'Weekday changes apply to following events only. ':''}Completed events and exceptions stay unchanged.</small>
      </>}
    </>}
    </>:<>
      <div className="weekdays" role="group" aria-label="Repeat">
        <button disabled={saving} aria-pressed={!days.length} onClick={()=>setDays([])}>Only once</button>
        {labels.map((name,i)=><button key={name} disabled={saving} aria-pressed={days.includes(i+1)}
          onClick={()=>setDays(old=>old.includes(i+1)?old.filter(n=>n!==i+1):[...old,i+1])}>
          {name.slice(0,2)}</button>)}
      </div>
      {days.length>0&&<EndField value={until} set={limit} disabled={saving}/>}
      {item&&days.length>0&&startMin!==undefined&&!days.includes(weekday(startMin))&&
        <small>Keep this event and repeat on selected days.</small>}
    </>}
    <label>Notes<textarea rows={2} value={notes} readOnly={saving} placeholder="Optional"
      onChange={e => setNotes(e.target.value)}/></label>
    {following&&boundary!=null&&originalDay!==undefined&&days.length>0&&!hasMatch(originalDay,days,boundary)&&
      <p role="alert">No selected weekday falls before the stop date. This rule will create no events.</p>}
    {attempted && validation && <p role="alert">{validation}</p>}
    {storageError && <p role="alert">{storageError}</p>}
    <div className="editor-actions">
      {item && <button className="discard" disabled={saving} onClick={() => void submit(true)}>Delete event</button>}
      <button disabled={saving} onClick={close}>Cancel</button>
      <button className="save-event" disabled={saving} onClick={() => void submit()}>{saving ? 'Saving…' : 'Save'}</button>
    </div>
    </>}
    {ends&&item?.repeat&&<SeriesEnds target={{kind:'event',id:item.id.split('@')[0],revision:item.repeat.revision,stop:item.repeat.stop}}
      cancel={()=>manage(false)} saved={()=>{close();void planning.refresh()}}/>}
    {asking&&next!==undefined&&originalDay!==undefined&&<ScopeDialog kind="events" start={originalDay} next={next} days={days}
      cancel={()=>ask(false)} choose={choice=>void submit(false,choice)}/>}
  </dialog>
}
