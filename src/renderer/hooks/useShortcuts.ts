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
      (e.target.matches('input,textarea,select') || e.target.isContentEditable)) return false
  return !e.ctrlKey && e.key === 'Delete'
}

export function useShortcuts(planning:Planning,schedule:boolean,openInput:()=>void) {
  const {deleteEvent,calendar:{selected,setSelected}} = planning
  const deleting = useRef(false)
  useEffect(() => {
    function shortcut(e:KeyboardEvent) {
      // Chromium can undo a previously blurred field even when a button has focus.
      // Limit native editing to the focused text control, without invoking a command.
      if (e.ctrlKey && ['z','y'].includes(e.key.toLowerCase()) && !e.isComposing &&
          e.keyCode !== 229 && e.target instanceof HTMLElement &&
          !e.target.matches('input:not([type=checkbox]),textarea,select') && !e.target.isContentEditable) {
        e.preventDefault()
        return
      }
      if(schedule&&e.ctrlKey&&e.key.toLowerCase()==='k'&&!e.defaultPrevented&&!e.isComposing&&
          e.keyCode!==229&&!e.repeat&&!e.shiftKey&&!e.altKey&&!e.metaKey&&!document.querySelector('dialog[open]')&&
          !(e.target instanceof HTMLElement&&(e.target.matches('input,textarea,select')||e.target.isContentEditable))){
        e.preventDefault()
        openInput()
        return
      }
      if (!shouldHandleShortcut(e)) return
      if (schedule && selected && !deleting.current) {
        e.preventDefault()
        deleting.current = true
        void deleteEvent(selected).then(result => {
          if (result.ok) setSelected(current => current === selected ? undefined : current)
        }).finally(() => { deleting.current = false })
      }
    }
    window.addEventListener('keydown',shortcut)
    return () => window.removeEventListener('keydown',shortcut)
  },[deleteEvent,schedule,selected,setSelected,openInput])
}
