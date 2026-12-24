import { useLayoutEffect, useRef, useState } from 'react'
import { useComposition } from '../hooks/useShortcuts'
import { parseMinute, localText } from '../../shared/civil'
import { DateTime } from 'luxon'
import type { ScheduleEvent } from '../../shared/schedule'
import type { Planning } from '../hooks/usePlanning'

export type EditorSeed = {item:ScheduleEvent} | {start:string,end?:string}
const format = "yyyy-MM-dd'T'HH:mm"
function later(local:string) {
  return local ? DateTime.fromISO(local,{zone:'utc'}).plus({minutes:30}).toFormat(format) : ''
}

type Props = {seed:EditorSeed,planning:Planning,close:()=>void}

export function EventEditor({seed,planning,close}:Props) {
  const ime = useComposition()
  const item = 'item' in seed ? seed.item : undefined
  const initial = 'start' in seed ? seed.start : localText(seed.item.startMin)
  const [start,setStart] = useState(initial)
  const [end,setEnd] = useState('start' in seed ? seed.end ?? later(initial) : localText(seed.item.endMin))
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
  function validate(){
    if (!title.trim()) return 'Enter an event title.'
    if(startMin===undefined || endMin===undefined) return 'Enter valid start and end dates and times.'
    if (startMin >= endMin) return 'End must be later than start.'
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
      : await planning.saveEvent({title:title.trim(),startMin:startMin!,endMin:endMin!,notes},item)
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
        onChange={e => { setStart(e.target.value); if (follow.current) setEnd(later(e.target.value)) }}/></label>
      <label>End<input type="datetime-local" value={end} readOnly={saving}
        onChange={e => { follow.current = false; setEnd(e.target.value) }}/></label>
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
