import { contextBridge, ipcRenderer } from 'electron'
import type { PlanningAPI } from '../shared/types'

const channels = [
  'tasks:list','tasks:create','tasks:update','tasks:delete','tasks:reorder','tasks:setCompleted',
  'events:list','events:create','events:update','events:delete',
  'goals:list','goals:create','goals:delete','goals:rename','goals:addStep','goals:renameStep','goals:removeStep','goals:setStepCompleted',
  'planning:undo','settings:get','settings:set'
] as const satisfies readonly (keyof PlanningAPI)[]

contextBridge.exposeInMainWorld('dayflow', Object.fromEntries(
  channels.map(channel => [channel,(...args:unknown[]) => ipcRenderer.invoke(channel,...args)])
))
