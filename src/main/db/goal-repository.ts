import { randomUUID } from 'node:crypto'
import type { Goal, GoalStep } from '../../shared/types'
import { id, title } from '../../shared/schemas'
import { percent } from '../../shared/progress'
import { Repository } from './rows'

export class GoalConflict extends Error {}

export class Goals extends Repository {
  list() {
    const rows = this.db.prepare('SELECT id FROM goals ORDER BY rowid').all() as {id:string}[]
    return rows.map(row => this.get(row.id))
  }
  get(key:string): Goal {
    const goal = this.db.prepare(`SELECT id,title,total_steps,completed_steps FROM goals
      JOIN goal_progress ON goal_id=id WHERE id=?`).get(id.parse(key)) as
      {id:string,title:string,total_steps:number,completed_steps:number} | undefined
    if (!goal) throw new Error('Missing goal')
    const steps = this.db.prepare(`SELECT id,title,goal_id AS goalId,sort_order AS sortOrder,completed_at_ms AS completedAtMs
      FROM goal_steps WHERE goal_id=? ORDER BY sort_order,id`).all(key) as GoalStep[]
    return {id:key,title:goal.title,steps,progress:percent(goal.completed_steps,goal.total_steps)}
  }
  create(name:string) {
    const key = randomUUID()
    this.change('goals',key,'INSERT INTO goals VALUES (?,?)',key,title.parse(name))
    return this.get(key)
  }
  delete(key:string,expectedSteps:string[]) {
    const {steps} = this.get(key)
    if (steps.length !== expectedSteps.length || steps.some((step,i) => step.id !== expectedSteps[i])) {
      throw new GoalConflict()
    }
    // Record children first. Undo restores the parent before its children.
    for (const step of steps) {
      this.change('goal_steps',step.id,'DELETE FROM goal_steps WHERE goal_id=? AND id=?',key,step.id)
    }
    this.change('goals',key,'DELETE FROM goals WHERE id=?',key)
  }
  rename(key:string,name:string) {
    this.change('goals',key,'UPDATE goals SET title=? WHERE id=?',title.parse(name),id.parse(key))
    return this.get(key)
  }
  addStep(goal:string,name:string) {
    const key = randomUUID()
    this.change('goal_steps',key,`INSERT INTO goal_steps SELECT ?,?,?,coalesce(max(sort_order)+1,0),NULL
      FROM goal_steps WHERE goal_id=?`,key,id.parse(goal),title.parse(name),goal)
    return this.get(goal)
  }
  renameStep(goal:string,key:string,name:string) {
    this.change('goal_steps',key,'UPDATE goal_steps SET title=? WHERE goal_id=? AND id=?',title.parse(name),id.parse(goal),id.parse(key))
    return this.get(goal)
  }
  removeStep(goal:string,key:string) {
    this.change('goal_steps',key,'DELETE FROM goal_steps WHERE goal_id=? AND id=?',id.parse(goal),id.parse(key))
    return this.get(goal)
  }
  setStepCompleted(goal:string,key:string,done:boolean) {
    if (typeof done !== 'boolean') throw new TypeError()
    this.change('goal_steps',key,`UPDATE goal_steps SET completed_at_ms=CASE WHEN ? THEN coalesce(completed_at_ms,?) ELSE NULL END
      WHERE goal_id=? AND id=?`,Number(done),Date.now(),id.parse(goal),id.parse(key))
    return this.get(goal)
  }
}
