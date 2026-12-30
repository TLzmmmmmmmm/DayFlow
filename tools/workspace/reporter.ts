import type { Reporter,TestCase,TestResult,TestError,FullResult } from '@playwright/test/reporter'
import { key,record } from './records'

function identity(t:TestCase,r:TestResult){
  return {attempt:key(t.id,r.retry,t.repeatEachIndex),test:t.id,title:t.titlePath(),location:t.location,
    retry:r.retry,repeat:t.repeatEachIndex,worker:r.workerIndex,parallel:r.parallelIndex,start:r.startTime}
}

export default class Ledger implements Reporter {
  onTestBegin(t:TestCase,r:TestResult){record('begin',identity(t,r))}
  onTestEnd(t:TestCase,r:TestResult){
    record('end',{...identity(t,r),status:r.status,expected:t.expectedStatus,duration:r.duration,
      errors:r.errors,attachments:r.attachments.map(({path,name,contentType})=>({path,name,contentType})),
      reproduce:['--grep',t.title.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),t.location.file]})
  }
  onError(error:TestError){record('error',{error})}
  onEnd(result:FullResult){record('suite',{status:result.status,duration:result.duration})}
}
