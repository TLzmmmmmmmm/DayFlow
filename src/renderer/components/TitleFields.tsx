import type { Result } from '../../shared/types'
import { useComposition } from '../hooks/useShortcuts'
import { useRef, useState } from 'react'

export function AddTitle({label, add, disabled = false,children}: {children?:React.ReactNode,label: string, disabled?:boolean, add: (title: string) => Promise<Result<unknown>>}) {
  const ime = useComposition()
  const input = useRef<HTMLInputElement>(null)
  function submit() {
    if (disabled) return
    const field = input.current!
    const title = field.value.trim()
    if (title) {
      void add(title).then(result => {
        if (!result.ok && !field.value && field.isConnected) field.value = title
      })
      field.value = ''
    }
    field.focus()
  }
  return <div className="add-title">
    <button disabled={disabled} aria-label={label} onClick={submit}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" stroke="currentColor"
        strokeWidth="1.8" strokeLinecap="round"><path d="M3 8h10M8 3v10"/></svg>
    </button>
    <input {...ime.handlers} disabled={disabled} ref={input} placeholder={label + '…'} aria-label={label}
      onKeyDown={e => {
        if (ime.composing(e.nativeEvent)) return
        if (e.key === 'Escape') e.currentTarget.value = ''
        if (e.key === 'Enter' && !e.repeat) submit()
      }}/>
    {children}
    <kbd aria-label="Enter">
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none"
        stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M13.5 3v4.5a2 2 0 0 1-2 2h-9M6 6 2.5 9.5 6 13"/>
      </svg>
    </kbd>
  </div>
}

type TitleProps = { discard:()=>void, label: string, title: string, rename: (title: string,expected:string) => Promise<Result<unknown>> }

export function TitleField({ label, title, rename, discard }: TitleProps) {
  const ime = useComposition()
  const [draft,setDraft] = useState<string>()
  const [pending,setPending] = useState<string>()
  const revision = useRef(0)
  const submitted = pending ?? title
  const original = useRef(submitted)
  // Focus may return before React paints the preceding blur.
  const inFlight = useRef<string | undefined>(undefined)
  // Only a conflict reply can advance this snapshot. Refocusing or refreshing
  // the list does not mean the user reviewed another title.
  const [conflict,setConflict] = useState<string>()
  const failed = conflict !== undefined
  const enter = useRef(false)
  return <input {...ime.handlers} className="item-title" aria-label={label} title={title}
    aria-invalid={failed || undefined} value={draft ?? submitted}
    onFocus={() => { if (!failed) original.current = inFlight.current ?? submitted }}
    onChange={e => setDraft(e.currentTarget.value)}
    onBlur={e => {
      const value = e.currentTarget.value.trim()
      const retry = enter.current
      enter.current = false
      // A failed draft must not overwrite a refreshed title on incidental blur.
      if (failed && (!retry || inFlight.current !== undefined || !value)) return
      setDraft(undefined)
      if (!failed && (!value || value === original.current)) return
      const ticket = ++revision.current
      inFlight.current = value
      setPending(value)
      const expected = conflict ?? original.current
      void rename(value,expected).then(result => {
        if (ticket !== revision.current) return
        inFlight.current = undefined
        setPending(undefined)
        if (!result.ok && result.error.code==='TITLE_CONFLICT') {
          setDraft(current => current ?? value)
          setConflict(result.error.currentTitle ?? expected)
        } else if (!result.ok && failed) {
          setDraft(current => current ?? value)
        } else {
          setConflict(undefined)
        }
      })
    }}
    onKeyDown={e => {
      if (ime.composing(e.nativeEvent)) return
      if (e.key === 'Escape') {
        e.currentTarget.value = original.current
        setDraft(undefined)
        if (failed) discard()
        setConflict(undefined)
      }
      if (e.key === 'Enter') enter.current = true
      if (e.key === 'Escape' || e.key === 'Enter') e.currentTarget.blur()
    }}/>
}

// Reflect clicks while IPC is pending. Only the latest request may release the draft.
export function Completion({name,done,save}: {
  name:string,done:boolean,save:(value:boolean) => Promise<Result<unknown>>
}) {
  const [pending,setPending] = useState<boolean>()
  const revision = useRef(0)
  return <input type="checkbox" aria-label={name} checked={pending ?? done}
    onChange={e => {
      const ticket = ++revision.current
      const value = e.currentTarget.checked
      setPending(value)
      void save(value).finally(() => {
        if (ticket === revision.current) setPending(undefined)
      })
    }}/>
}
