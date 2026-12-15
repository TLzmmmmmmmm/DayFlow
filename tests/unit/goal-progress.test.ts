import { test, expect } from 'vitest'
import { progressPercent, setStepDone } from '../../src/shared/progress'

function steps(total: number, done: number) {
  return Array.from({length: total}, (_, i) => ({
    id: String(i), title: 'Step ' + i, goalId: 'goal', sortOrder: i, completedAtMs: i < done ? 0 : null
  }))
}

test.each([[0,0,0], [4,2,50], [5,2,40], [3,3,100], [3,2,67]])(
  '%i equal steps with %i completed display %i percent', (total, done, expected) => {
    expect(progressPercent(steps(total,done))).toBe(expected)
  })

test('repeating a completion keeps the first timestamp and one vote', () => {
  const once = setStepDone(steps(4,0), '0', 123)
  const twice = setStepDone(once, '0', 456)
  expect(twice).toEqual(once)
  expect(progressPercent(twice)).toBe(25)
  expect(progressPercent(setStepDone(twice,'0',null))).toBe(0)
})
