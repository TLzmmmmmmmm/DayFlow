import { eventTime, type ScheduleEvent } from '../../shared/schedule'

type Props = {
  events: ScheduleEvent[]
  selected?: string
  setSelected: (id: string) => void
}

export function ScheduleList({events, selected, setSelected}: Props) {
  return <section className="agenda panel">
    <h3><span>▣</span>Schedule</h3>
    {events.map(item =>
      <button key={item.id} data-id={item.id} className={item.category}
        data-start-ms={item.startAtMs} data-end-ms={item.endAtMs}
        aria-pressed={selected === item.id} onClick={() => setSelected(item.id)}>
        <i/><span>{item.title}</span><time>{eventTime(item)}</time>
      </button>
    )}
    {!events.length && <p>No events</p>}
  </section>
}

export function TodoPreview() {
  return <section className="panel todos">
    <h3><span>☑</span>To do list</h3>
    {['整理笔记', 'Review resume', '买菜'].map(title =>
      <div key={title}><input type="checkbox" disabled aria-label={title}/>{title}</div>
    )}
  </section>
}

export function GoalPreview() {
  return <section className="panel goals">
    <h3><span>◎</span>Goal</h3>
    {(['完成 ML 课程', '健身提升', '发布个人项目']).map((name, i) => {
      const value = [72, 60, 40][i]
      return <div key={name}>
        <span>{name}</span><small>{value}%</small>
        <progress aria-label={name} max={100} value={value}/>
      </div>
    })}
  </section>
}
