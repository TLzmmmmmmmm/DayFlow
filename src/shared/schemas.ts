import { z } from 'zod'

export const title = z.string().trim().min(1).refine(text => !text.includes('\0'))
export const id = z.uuid()
export const day = z.iso.date()
export const instant = z.int().min(-8640000000000000).max(8640000000000000)
export const taskDraft = z.strictObject({title, planDate:day})
export const eventFields = z.strictObject({
  title, startAtMs:instant, endAtMs:instant, notes:z.string(),
  category:z.enum(['study','project','work','health','personal','other'])
})
export const eventDraft = eventFields.refine(item => item.startAtMs < item.endAtMs)
export const dateRange = z.tuple([day,day]).refine(([a,b]) => a < b)
export const eventRange = z.tuple([instant,instant]).refine(([a,b]) => a < b)
export const goalDraft = z.strictObject({title})
export const stepDraft = goalDraft.extend({goalId:id})
