import type { Result } from '../../shared/types'
import { useComposition } from '../hooks/useShortcuts'
import { useRef, useState } from 'react'

export function AddTitle({label, add, disabled = false}: {label: string, disabled?:boolean, add: (title: string) => Promise<Result<unknown>>}) {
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
    <button disabled={disabled} aria-label={label} onClick={submit}>＋</button>
    <input {...ime.handlers} disabled={disabled} ref={input} placeholder={label + '…'} aria-label={label}
      onKeyDown={e => {
        if (ime.composing(e.nativeEvent)) return
        if (e.key === 'Escape') e.currentTarget.value = ''
        if (e.key === 'Enter' && !e.repeat) submit()
      }}/>
    <kbd>↵</kbd>
  </div>
}

type TitleProps = { label: string, title: string, rename: (title: string) => Promise<Result<unknown>> }

export function TitleField({ label, title, rename }: TitleProps) {
  const ime = useComposition()
  const [draft,setDraft] = useState<string>()
  const [pending,setPending] = useState<string>()
  const revision = useRef(0)
  const submitted = pending ?? title
  return <input {...ime.handlers} className="item-title" aria-label={label} title={title} value={draft ?? submitted} onChange={e => setDraft(e.currentTarget.value)}
    onBlur={e => {
      const value = e.currentTarget.value.trim()
      setDraft(undefined)
      if (!value || value === submitted) return
      const ticket = ++revision.current
      setPending(value)
      void rename(value).finally(() => {
        if (ticket === revision.current) setPending(undefined)
      })
    }}
    onKeyDown={e => {
      if (ime.composing(e.nativeEvent)) return
      if (e.key === 'Escape') e.currentTarget.value = submitted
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
