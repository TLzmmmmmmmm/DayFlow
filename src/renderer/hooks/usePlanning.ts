import { useState } from 'react'
import type { DateTime } from 'luxon'
import type { Goal, Task } from '../../shared/types'
import type { ScheduleEvent } from '../../shared/schedule'
import { visibleEvents } from '../../shared/schedule'

export function usePlanning(date: DateTime<true>) {
  const [events, setEvents] = useState<ScheduleEvent[]>([])
  const [selected, setSelected] = useState<string>()
  const [tasks, setTasks] = useState<Task[]>([])
  const [goals, setGoals] = useState<Goal[]>([])
  function saveGoal(goal: Goal) {
    setGoals(previous => previous.some(item => item.id === goal.id)
      ? previous.map(item => item.id === goal.id ? goal : item)
      : [...previous, goal])
  }
  const day = date.toISODate()
  const todayTasks = tasks.filter(task => task.planDate === day).sort((a,b) => a.sortOrder - b.sortOrder)
  function replaceDay(next: Task[]) {
    setTasks(previous => [
      ...previous.filter(task => task.planDate !== day),
      ...next.map((task, sortOrder) => ({ ...task, sortOrder }))
    ])
  }
  const visible = visibleEvents(events, date)
  function onRangeChange(id: string, startAtMs: number, endAtMs: number) {
    if (!(startAtMs < endAtMs)) return
    const updatedAtMs = Date.now()
    setEvents(previous => previous.map(item =>
      item.id === id ? { ...item, startAtMs, endAtMs, updatedAtMs } : item
    ))
    setSelected(id)
  }
  return {
    goals, saveGoal,
    calendar: { events: visible, selected, setSelected, onRangeChange },
    checklist: { date: day, tasks: todayTasks, onChange: replaceDay }
  }
}

export type Planning = ReturnType<typeof usePlanning>
