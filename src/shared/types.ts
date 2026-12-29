export interface Task {
  repeat?: import('./following').RepeatInfo
  id: string
  originalDate: string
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
  progress: number
  id: string
  title: string
  steps: GoalStep[]
}

type Handlers = import('../main/ipc/planning').Handlers
export type Result<T> = {ok:true,data:T} | {ok:false,error:{code:string,message:string,currentTitle?:string}}
export type PlanningAPI = {
  [K in keyof Handlers]: (...args:Parameters<Handlers[K]>) => Promise<Result<Awaited<ReturnType<Handlers[K]>>>>
}
declare global {
  interface Window { dayflow: PlanningAPI }
}
