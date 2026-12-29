import { isDeepStrictEqual } from 'node:util'
import { randomUUID } from 'node:crypto'
import type { Goal, GoalStep } from '../../shared/types'
import { id, title } from '../../shared/schemas'
import { percent } from '../../shared/progress'
import { Repository, TitleConflict } from './rows'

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
    if (!goal) throw new GoalConflict()
    const steps = this.db.prepare(`SELECT id,title,goal_id AS goalId,sort_order AS sortOrder,completed_at_ms AS completedAtMs
      FROM goal_steps WHERE goal_id=? ORDER BY sort_order,id`).all(key) as GoalStep[]
    return {id:key,title:goal.title,steps,progress:percent(goal.completed_steps,goal.total_steps)}
  }
  create(name:string) {
    const key = randomUUID()
    this.change('INSERT INTO goals VALUES (?,?)',key,title.parse(name))
    return this.get(key)
  }
  private step(goal:string,key:string) {
    const step=this.get(goal).steps.find(s=>s.id===key)
    if(!step)throw new GoalConflict()
    return step
  }
  delete(key:string,seed:Goal) {
    const current=this.get(key)
    if(!isDeepStrictEqual(current,seed))throw new GoalConflict()
    const {steps}=current
    for (const step of steps) {
      this.change('DELETE FROM goal_steps WHERE goal_id=? AND id=?',key,step.id)
    }
    this.change('DELETE FROM goals WHERE id=?',key)
  }
  rename(key:string,name:string,expected:string) {
    const current=this.get(key).title
    if(current!==expected && current!==name)throw new TitleConflict(current)
    this.change('UPDATE goals SET title=? WHERE id=?',title.parse(name),id.parse(key))
    return this.get(key)
  }
  addStep(goal:string,name:string) {
    const key = randomUUID()
    this.change(`INSERT INTO goal_steps SELECT ?,?,?,coalesce(max(sort_order)+1,0),NULL
      FROM goal_steps WHERE goal_id=?`,key,id.parse(goal),title.parse(name),goal)
    return this.get(goal)
  }
  renameStep(goal:string,key:string,name:string,expected:string) {
    const current=this.step(goal,key).title
    if(current!==expected && current!==name)throw new TitleConflict(current)
    this.change('UPDATE goal_steps SET title=? WHERE goal_id=? AND id=?',title.parse(name),id.parse(goal),id.parse(key))
    return this.get(goal)
  }
  removeStep(goal:string,key:string,seed:GoalStep) {
    if(!isDeepStrictEqual(this.step(goal,key),seed))throw new GoalConflict()
    this.change('DELETE FROM goal_steps WHERE goal_id=? AND id=?',id.parse(goal),id.parse(key))
    return this.get(goal)
  }
  setStepCompleted(goal:string,key:string,done:boolean,expected:boolean) {
    if((this.step(goal,key).completedAtMs!==null)!==expected)throw new GoalConflict()
    if (typeof done !== 'boolean') throw new TypeError()
    this.change(`UPDATE goal_steps SET completed_at_ms=CASE WHEN ? THEN coalesce(completed_at_ms,?) ELSE NULL END
      WHERE goal_id=? AND id=?`,Number(done),Date.now(),id.parse(goal),id.parse(key))
    return this.get(goal)
  }
}
