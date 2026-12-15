import { useRef } from 'react'

export function AddTitle({label, add}: {label: string, add: (title: string) => void}) {
  const input = useRef<HTMLInputElement>(null)
  function submit() {
    const field = input.current!
    const title = field.value.trim()
    if (title) {
      add(title)
      field.value = ''
    }
    field.focus()
  }
  return <div className="add-title">
    <button aria-label={label} onClick={submit}>＋</button>
    <input ref={input} placeholder={label + '…'} aria-label={label}
      onKeyDown={e => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.nativeEvent.keyCode !== 229) submit()
      }}/>
    <kbd>↵</kbd>
  </div>
}

type TitleProps = { label: string, title: string, rename: (title: string) => void }

export function TitleField({ label, title, rename }: TitleProps) {
  return <input className="item-title" aria-label={label} title={title} defaultValue={title}
    onBlur={e => {
      const value = e.currentTarget.value.trim() || title
      e.currentTarget.value = value
      if (value !== title) rename(value)
    }}
    onKeyDown={e => {
      if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return
      if (e.key === 'Escape') e.currentTarget.value = title
      if (e.key === 'Escape' || e.key === 'Enter') e.currentTarget.blur()
    }}/>
}
