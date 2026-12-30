import { existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

const python=process.env.DAYFLOW_PYTHON ||
  (existsSync('C:/msys64/ucrt64/bin/python.exe')?'C:/msys64/ucrt64/bin/python.exe':'python')
const result=spawnSync(python,['-B',join(import.meta.dirname,'workspace','main.py'),...process.argv.slice(2)],
  {stdio:'inherit',env:{...process.env,DAYFLOW_NODE:process.execPath,PYTHONUTF8:'1'}})
if(result.error)throw result.error
process.exitCode=result.status??1
