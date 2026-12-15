import { useState } from 'react'
import type { DateTime } from 'luxon'
import { sampleDay } from '../../../tests/fixtures/day'
import { visibleEvents } from '../../shared/schedule'

export function usePlanning(date: DateTime<true>) {
  const [events, setEvents] = useState(() => sampleDay(date))
  const [selected, setSelected] = useState<string>()
  const visible = visibleEvents(events, date)
  function onRangeChange(id: string, startAtMs: number, endAtMs: number) {
    if (!(startAtMs < endAtMs)) return
    const updatedAtMs = Date.now()
    setEvents(previous => previous.map(item =>
      item.id === id ? { ...item, startAtMs, endAtMs, updatedAtMs } : item
    ))
    setSelected(id)
  }
  return { events: visible, selected, setSelected, onRangeChange }
}
