import type {ElectronApplication} from '@playwright/test'
export async function rows(app:ElectronApplication){
  return app.evaluate(({app})=>{
    const {createRequire}:typeof import('node:module')=process.mainModule!.require('node:module')
    const SQLite:typeof import('better-sqlite3')=createRequire(app.getAppPath()+'/package.json')('better-sqlite3')
    const db=new SQLite(app.getPath('userData')+'/dayflow-v2.sqlite',{readonly:true})
    try{
      if(db.pragma('integrity_check',{simple:true})!=='ok'||db.prepare('PRAGMA foreign_key_check').get())throw Error('SQLite integrity')
      return db.prepare('SELECT id,start_min,end_min,color_key,completed,notes,title FROM events ORDER BY id').all() as {id:string,title:string,start_min:number,end_min:number,completed:number,color_key:number,notes:string}[]
    }finally{db.close()}
  })
}
