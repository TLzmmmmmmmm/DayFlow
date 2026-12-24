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
