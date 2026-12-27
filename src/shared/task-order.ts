type Row = {id:string, completed:boolean}

// Keep the persisted sequence independent of the two visible groups.
export function groupedTasks<T extends Row>(tasks:readonly T[]){
  return [...tasks.filter(t=>!t.completed),...tasks.filter(t=>t.completed)]
}

export function moveWithinGroup(tasks:readonly Row[],source:string,target:string){
  const from=tasks.find(t=>t.id===source)
  if(!from||source===target)return
  const ids=tasks.filter(t=>t.completed===from.completed).map(t=>t.id)
  const to=ids.indexOf(target)
  if(to<0)return
  ids.splice(to,0,...ids.splice(ids.indexOf(source),1))
  let i=0
  return tasks.map(t=>t.completed===from.completed?ids[i++]:t.id)
}

// Validate against the rows read in the write transaction, including checkboxes
// which might have changed between drag start and drop.
export function preservesGroups(rows:readonly Row[],ids:readonly string[]){
  const states=new Map(rows.map(t=>[t.id,t.completed]))
  return rows.length===ids.length&&new Set(ids).size===rows.length&&
    ids.every((id,i)=>states.get(id)===rows[i].completed)
}
