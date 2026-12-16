import {useEffect,useRef} from 'react'
import type {Planning} from './usePlanning'

export function useComposition() {
  const active = useRef(false)
  return {
    handlers:{
      onCompositionStart:() => { active.current = true },
      onCompositionEnd:() => { active.current = false }
    },
    composing:(e:KeyboardEvent) => active.current || e.isComposing || e.keyCode === 229
  }
}

export function shouldHandleShortcut(e:KeyboardEvent) {
  if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || e.repeat ||
      e.shiftKey || e.altKey || e.metaKey || document.querySelector('dialog[open]')) return false
  if (e.target instanceof HTMLElement &&
      (e.target.matches('input:not([type=checkbox]),textarea,select') || e.target.isContentEditable)) return false
  return e.ctrlKey ? e.key.toLowerCase() === 'z' : e.key === 'Delete'
}

export function useShortcuts(planning:Planning,schedule:boolean) {
  const {undo,deleteEvent,calendar:{selected,setSelected}} = planning
  const deleting = useRef(false)
  useEffect(() => {
    function shortcut(e:KeyboardEvent) {
      if (!shouldHandleShortcut(e)) return
      if (e.ctrlKey) {
        e.preventDefault()
        undo()
      } else if (schedule && selected && !deleting.current) {
        e.preventDefault()
        deleting.current = true
        void deleteEvent(selected).then(result => {
          if (result.ok) setSelected(current => current === selected ? undefined : current)
        }).finally(() => { deleting.current = false })
      }
    }
    window.addEventListener('keydown',shortcut)
    return () => window.removeEventListener('keydown',shortcut)
  },[undo,deleteEvent,schedule,selected,setSelected])
}
