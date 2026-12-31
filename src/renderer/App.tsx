import './tools.css'
import {ClearHistory} from './components/ClearHistory'
import {SeriesEnds} from './components/SeriesEnds'
import {CopyMenu,CopyContext} from './components/CopyContext'
import type {Purpose} from '../shared/context'
import {QuickInput} from './components/QuickInput'
import {useRollover} from './hooks/useRollover'
import logo from '../../build/dayflow-logo-final.svg?no-inline'
import { Tasks } from './pages/Tasks'
import { usePlanning } from './hooks/usePlanning'
import { Schedule } from './pages/Schedule'
import { useShortcuts } from './hooks/useShortcuts'
import { useEffect,useState } from 'react'
import { DateNavigator, localToday } from './components/DateNavigator'

export function App() {
  const [date, select] = useState(localToday)
  const planning = usePlanning(date)
  const [page, navigate] = useState<'schedule' | 'tasks'>('schedule')
  const [goalEntry, setGoalEntry] = useState<{id?: string}>()
  function openTasks(goal?: {id?: string}) {
    setGoalEntry(goal)
    navigate('tasks')
  }
  const {recovery,retry,canClear}=useRollover({date,select},planning)
  const [history,showHistory]=useState(false)
  function openHistory(){
    const inputs=document.querySelectorAll<HTMLInputElement>('.add-title input,input.item-title')
    if([...inputs].some(el=>el.matches('[aria-invalid=true]')||el.value!==(el.matches('.item-title')?el.title:''))){
      notify('Finish editing before clearing history.')
      return
    }
    if(!canClear()||planning.writing||!planning.checklist.ready||planning.error){
      notify('Wait for changes to finish and resolve any errors first.')
      return
    }
    showHistory(true)
  }
  const [tool,open]=useState<'input'|Purpose|HTMLElement>()
  const [ends,manage]=useState(false)
  const [receipt,notify]=useState('')
  useEffect(()=>{
    if(!receipt)return
    const timer=setTimeout(()=>notify(''),4000)
    return ()=>clearTimeout(timer)
  },[receipt])
  useShortcuts(planning,page === 'schedule',()=>open('input'))
  const actions=<>
    <button className="tool-action" disabled={page!=='schedule'} onClick={()=>open('input')} title="Ctrl+K">
      <b aria-hidden="true">＋</b> Quick Input</button>
    <button className="tool-action" aria-haspopup="dialog" onClick={e=>open(e.currentTarget)}>
      <b aria-hidden="true">⧉</b> Copy Context <small aria-hidden="true">▾</small></button>
  </>
  const carryError=recovery==='exhausted'||(recovery==='retrying'&&planning.checklist.ready)
  return <main>
    {(carryError||planning.error) && <div role="alert" className="storage-error">
      {carryError && (recovery==='exhausted'
        ? <>Could not carry over unfinished tasks. Please retry. <button onClick={retry}>Retry</button></>
        : 'Could not carry over unfinished tasks. Retrying…')}
      {planning.error && <>
        {planning.error}
        <button onClick={() => { planning.dismiss(); void planning.refresh() }}>Reload</button>
        <button aria-label="Dismiss" onClick={planning.dismiss}>×</button>
      </>}
    </div>}
    <aside>
      <h1><img src={logo} alt=""/>DayFlow</h1>
      <nav>
        <button aria-current={page === 'schedule' ? 'page' : undefined} onClick={() => navigate('schedule')}>
          <b aria-hidden="true">▣</b> Schedule
        </button>
        <button aria-current={page === 'tasks' ? 'page' : undefined} onClick={() => openTasks()}>
          <b aria-hidden="true">☑</b> Tasks
        </button>
        {actions}
      </nav>
      <DateNavigator date={date} select={select}/>
      <button className="settings series-entry" onClick={openHistory} aria-haspopup="dialog">
        <svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor"
          strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 5h14M7 5V3h6v2M5 5l1 12h8l1-12M8.5 8v6m3-6v6"/>
        </svg>Clear History</button>
      <button className="settings series-entry" onClick={()=>manage(true)}><b aria-hidden="true">↻</b>Manage Series</button>
      <span className="settings"><b>⚙</b> Settings</span>
    </aside>

    {history&&<ClearHistory close={()=>showHistory(false)} saved={async()=>{
      showHistory(false)
      const status=await planning.afterHistory()
      notify(status==='applied'?'History deleted.':'History deleted. Reload to check the latest data.')
    }}/>}
    {ends&&<SeriesEnds refresh={()=>void planning.refresh()} cancel={()=>manage(false)} saved={()=>{manage(false);void planning.refresh()}}/>}
    {tool==='input'&&<QuickInput date={date.toISODate()} close={()=>open(undefined)}
      done={s=>{open(undefined);notify(s);void planning.refresh()}}/>}
    {tool instanceof HTMLElement&&<CopyMenu trigger={tool} select={open} close={()=>open(undefined)}/>}
    {typeof tool==='string'&&tool!=='input'&&<CopyContext purpose={tool} date={date.toISODate()}
      close={()=>open(undefined)} done={s=>{open(undefined);notify(s)}}/>}
    {receipt&&<div className="tool-receipt" role="status">{receipt}</div>}
    {page === 'schedule'
      ? <Schedule openGoal={id => openTasks({id})} date={date} select={select} planning={planning}/>
      : <Tasks goalEntry={goalEntry} planning={planning} date={date} select={select} openSchedule={() => navigate('schedule')}/>}
  </main>
}
