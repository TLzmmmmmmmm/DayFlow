export interface Task {
  id: string
  planDate: string
  title: string
  completed: boolean
  sortOrder: number
}

export interface GoalStep {
  id: string
  goalId: string
  title: string
  sortOrder: number
  completedAtMs: number | null
}

export interface Goal {
  id: string
  title: string
  steps: GoalStep[]
}
