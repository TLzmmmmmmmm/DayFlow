import { contextBridge, ipcRenderer } from 'electron'
import type { PlanningAPI } from '../shared/types'

const channels = [
  'history:preview','history:cancel','history:commit',
  'context:summary','context:copy','preferences:get','preferences:save','prompt:copy',
  'import:inspect','import:commit',
  'tasks:rollover','tasks:recurring','tasks:list','tasks:create','tasks:update','tasks:delete','tasks:reorder','tasks:setCompleted',
  'ends:delete','ends:list','ends:read','ends:save','events:today','events:series','events:list','events:create','events:update','events:delete',
  'goals:list','goals:create','goals:delete','goals:rename','goals:addStep','goals:renameStep','goals:removeStep','goals:setStepCompleted',
  'settings:get','settings:set'
] as const satisfies readonly (keyof PlanningAPI)[]

contextBridge.exposeInMainWorld('dayflow', Object.fromEntries(
  channels.map(channel => [channel,(...args:unknown[]) => ipcRenderer.invoke(channel,...args)])
))

ipcRenderer.on('dayflow-resume',()=>window.dispatchEvent(new Event('dayflow-resume')))
