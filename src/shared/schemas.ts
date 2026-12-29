import {firstMinute,afterLastMinute} from './civil'
import { z } from 'zod'

export const title = z.string().trim().min(1).refine(text => !text.includes('\0'))
export const id = z.uuid()
export const day = z.iso.date()
export const coordinate = z.int().min(firstMinute).lt(afterLastMinute)
export const taskDraft = z.strictObject({title, planDate:day})
export const eventFields = z.strictObject({
  title, startMin:coordinate, endMin:coordinate, notes:z.string()
})
export const patchFields = eventFields.extend({completed:z.boolean()}).partial()
export const eventDraft = eventFields.refine(item => item.startMin < item.endMin)
export const dateRange = z.tuple([day,day]).refine(([a,b]) => a < b)
export const eventRange = z.tuple([coordinate,z.int().max(afterLastMinute)]).refine(([a,b]) => a < b)
export const goalDraft = z.strictObject({title})
export const stepDraft = goalDraft.extend({goalId:id})

const days=z.array(z.int().min(1).max(7)).min(1).max(7)
  .refine(a=>new Set(a).size===a.length).transform(a=>a.sort((x,y)=>x-y))
const repeatInfo=z.strictObject({days,revision:z.int(),stop:z.int().nullable(),
 deleted:z.literal(true).optional(),singleOnly:z.literal(true).optional(),next:z.int().optional(),guard:z.string().optional()})
const choice=z.enum(['until','all']).optional()
const snapshot=eventFields.extend({
  id:z.string(),completed:z.boolean(),colorKey:z.int(),createdAtMs:z.int(),updatedAtMs:z.int(),
  repeat:repeatInfo.optional()
})
export const ordinaryEvent=snapshot.omit({repeat:true}).extend({id})
export type OrdinaryEvent=z.output<typeof ordinaryEvent>
export const stepSnapshot=stepDraft.extend({id,sortOrder:z.int(),completedAtMs:z.int().nullable()})
export const goalSnapshot=goalDraft.extend({id,steps:z.array(stepSnapshot),progress:z.number()})
export const seriesCommand=z.discriminatedUnion('action',[
  z.strictObject({action:z.literal('repeat'),endDate:day.nullable().optional(),days,draft:eventDraft,seed:snapshot.optional()}),
  z.strictObject({action:z.literal('following'),choice,date:day,days,seed:snapshot,draft:eventDraft}),
  z.strictObject({action:z.literal('edit'),seed:snapshot,draft:eventDraft}),
  z.strictObject({action:z.literal('complete'),seed:snapshot,done:z.boolean()}),
  z.strictObject({action:z.literal('delete'),seed:snapshot}),
  z.strictObject({action:z.literal('stop'),seed:snapshot,date:day})
])
export type SeriesCommand=z.output<typeof seriesCommand>

const taskSnapshot=taskDraft.extend({
 id:z.string(),originalDate:day,sortOrder:z.int(),completed:z.boolean(),
 repeat:repeatInfo.optional()
})
export const ordinaryTask=taskSnapshot.omit({repeat:true}).extend({id})
const base={date:day,seed:taskSnapshot}
export const recurringTask=z.discriminatedUnion('action',[
 z.strictObject({action:z.literal('create'),endDate:day.nullable().optional(),date:day,planDate:day,days,title}),
 z.strictObject({action:z.literal('order'),date:day,planDate:day,ids:z.array(z.string()),expected:z.array(taskSnapshot)}),
 z.strictObject({action:z.literal('convert'),endDate:day.nullable().optional(),...base,days,title}),
 z.strictObject({action:z.literal('following'),choice,...base,days,title}),
 z.strictObject({action:z.literal('rename'),...base,title}),
 z.strictObject({action:z.literal('complete'),...base,done:z.boolean()}),
 z.strictObject({action:z.literal('delete'),...base}),
 z.strictObject({action:z.literal('stop'),...base})
])
export type TaskCommand=z.output<typeof recurringTask>

export const seriesKey=z.strictObject({kind:z.enum(['event','task']),id})
export const seriesEnd=seriesKey.extend({first:coordinate,minimum:coordinate.nullable(),stop:z.int().nullable(),revision:z.int(),
 title:z.string(),date:day,days,clock:z.strictObject({start:coordinate,duration:z.int().positive()}).nullable(),guard:z.string()})
export type SeriesKey=z.output<typeof seriesKey>
export type SeriesEnd=z.output<typeof seriesEnd>
