import type { GoalStep } from './types'

export function percent(completed:number,total:number) {
  return total ? Math.round(100 * completed / total) : 0
}

export function progressPercent(steps: GoalStep[]): number {
  if (!steps.length) return 0
  const completed = steps.filter(step => step.completedAtMs !== null).length
  return percent(completed,steps.length)
}

export function setStepDone(steps: GoalStep[], id: string, at: number | null): GoalStep[] {
  return steps.map(step => step.id === id
    ? { ...step, completedAtMs: at === null ? null : step.completedAtMs ?? at }
    : step)
}
