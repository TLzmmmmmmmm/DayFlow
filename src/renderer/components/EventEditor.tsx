import { useLayoutEffect, useRef, useState } from 'react'
import { useComposition } from '../hooks/useShortcuts'
import { resolveLocal } from '../../shared/time'
import { DateTime } from 'luxon'
import type { ScheduleEvent } from '../../shared/schedule'
import type { Planning } from '../hooks/usePlanning'

export type EditorSeed = {item:ScheduleEvent} | {start:string,end?:string}
const categories = ['study','project','work','health','personal','other'] as const
const format = "yyyy-MM-dd'T'HH:mm"
function later(local:string) {
  return local ? DateTime.fromISO(local,{zone:'utc'}).plus({minutes:30}).toFormat(format) : ''
}

type Props = {seed:EditorSeed,zone:string,planning:Planning,close:()=>void}

export function EventEditor({seed,zone,planning,close}:Props) {
  const ime = useComposition()
  const item = 'item' in seed ? seed.item : undefined
  const local = (ms:number) => DateTime.fromMillis(ms,{zone}).toFormat(format)
  const initial = 'start' in seed ? seed.start : local(seed.item.startAtMs)
  const [start,setStart] = useState(initial)
  const [end,setEnd] = useState('start' in seed ? seed.end ?? later(initial) : local(seed.item.endAtMs))
  const follow = useRef('start' in seed && !seed.end)
  const [startChoice,chooseStart] = useState(item?.startAtMs)
  const [endChoice,chooseEnd] = useState(item?.endAtMs)
  const starts = resolveLocal(start,zone)
  const ends = resolveLocal(end,zone)
  const [title,setTitle] = useState(item?.title ?? '')
  const [notes,setNotes] = useState(item?.notes ?? '')
  const [category,setCategory] = useState<ScheduleEvent['category']>(item?.category ?? 'other')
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

  // Preserve database precision for an untouched minute, including the second fold.
  function instant(options:number[],choice?:number) {
    if (choice !== undefined && options.includes(Math.floor(choice/60000)*60000)) return choice
    return options.length === 1 ? options[0] : undefined
  }
  const startAtMs = instant(starts,startChoice)
  const endAtMs = instant(ends,endChoice)
  function validate() {
    if (!title.trim()) return 'Enter an event title.'
    if (!starts.length || !ends.length) return (
      (!starts.length ? 'Start' : 'End')+' time is missing or does not exist in '+zone+'. Choose another time.')
    if (startAtMs === undefined || endAtMs === undefined) return 'Choose a UTC offset for each repeated time.'
    if (startAtMs >= endAtMs) return 'End must be later than start.'
    return ''
  }
  const validation = validate()
  async function submit(remove = false) {
    if (busy.current) return
    if (!remove && validation) {
      setAttempted(true)
      if (!title.trim()) input.current?.focus()
      return
    }
    busy.current = true
    setSaving(true)
    const result = remove && item
      ? await planning.deleteEvent(item.id)
      : await planning.saveEvent({title:title.trim(),startAtMs:startAtMs!,endAtMs:endAtMs!,category,notes},item)
    busy.current = false
    setSaving(false)
    if (result.ok) {
      planning.calendar.setSelected(result.data?.id)
      close()
    } else {
      planning.dismiss()
      setStorageError(result.error.message)
      input.current?.focus()
    }
  }

  return <dialog {...ime.handlers} className="event-editor" ref={dialog} aria-labelledby="editor-heading"
    onCancel={e => { e.preventDefault(); if (!busy.current) close() }}
    onKeyDown={e => {
      if (ime.composing(e.nativeEvent)) {
        if (e.key === 'Escape') e.preventDefault()
        return
      }
      if (e.key === 'Enter' && !e.shiftKey && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        if (!e.repeat) void submit()
      }
    }}>
    <header><h2 id="editor-heading">{item ? 'Edit event' : 'New event'}</h2>
      <button aria-label="Close editor" disabled={saving} onClick={close}>×</button>
    </header>
    <label className="event-title">Title
      <input ref={input} value={title} placeholder="What’s planned?" readOnly={saving}
        onChange={e => setTitle(e.target.value)}/>
    </label>
    <div className="event-times">
      <label>Start<input type="datetime-local" value={start} readOnly={saving}
        onChange={e => { chooseStart(undefined); setStart(e.target.value); if (follow.current) setEnd(later(e.target.value)) }}/></label>
      <label>End<input type="datetime-local" value={end} readOnly={saving}
        onChange={e => { chooseEnd(undefined); follow.current = false; setEnd(e.target.value) }}/></label>
    </div>
    <div className="event-times">
      {starts.length > 1 && <Offset label="Start" zone={zone} options={starts} value={startChoice} choose={chooseStart}/>}
      {ends.length > 1 && <Offset label="End" zone={zone} options={ends} value={endChoice} choose={chooseEnd}/>}
    </div>
    <div className="category-options" role="group" aria-label="Category">
      {categories.map(c => <button className={c} key={c} aria-pressed={category===c}
        disabled={saving} onClick={() => setCategory(c)}><i/>{c[0].toUpperCase()+c.slice(1)}</button>)}
    </div>
    <label>Notes<textarea rows={2} value={notes} readOnly={saving} placeholder="Optional"
      onChange={e => setNotes(e.target.value)}/></label>
    {attempted && validation && <p role="alert">{validation}</p>}
    {storageError && <p role="alert">{storageError}</p>}
    <div className="editor-actions">
      {item && <button className="discard" disabled={saving} onClick={() => void submit(true)}>Delete event</button>}
      <button disabled={saving} onClick={close}>Cancel</button>
      <button className="save-event" disabled={saving} onClick={() => void submit()}>{saving ? 'Saving…' : 'Save'}</button>
    </div>
  </dialog>
}

function Offset({label,zone,options,value,choose}:{
  label:string, zone:string, options:number[], value?:number, choose:(ms:number)=>void
}) {
  return <label>{label} offset
    <select value={value === undefined ? '' : Math.floor(value/60000)*60000} onChange={e => choose(Number(e.target.value))}>
      <option value="" disabled>Choose offset</option>
      {options.map(ms => <option key={ms} value={ms}>UTC{DateTime.fromMillis(ms,{zone}).toFormat('ZZ')}</option>)}
    </select>
  </label>
}
