export interface CounterGridItem { id: string; graded: boolean }
export interface CounterGridPlacement { id: string; column: number; row: number; width: number; height: number }
export interface CabinetSize { columns: number; rows: number }

export const counterFootprint = (graded: boolean) => graded ? { width: 3, height: 4 } : { width: 2, height: 3 }

/** Put each new rectangle into the first available physical space. Stop at the first
 * overflow so grandfathered stock keeps its order on subsequent display pages. */
export function packCounterGrid(items: CounterGridItem[], columns = 12, rowLimit = Infinity) {
  if (!Number.isInteger(columns) || columns < 3 || rowLimit!==Infinity&&!Number.isInteger(rowLimit) || rowLimit < 4) throw new Error('Invalid cabinet dimensions')
  const occupied: Uint8Array[] = [], placements: CounterGridPlacement[] = []
  let rows = 4
  function free(row:number,column:number,width:number,height:number) {
    for(let y=row;y<row+height;y++)for(let x=column;x<column+width;x++)if(occupied[y]?.[x])return false
    return true
  }
  for (const item of items) {
    const {width,height}=counterFootprint(item.graded)
    let placed=false
    for(let row=0;row+height<=rowLimit&&!placed;row++)for(let column=0;column+width<=columns;column++){
      if(!free(row,column,width,height))continue
      for(let y=row;y<row+height;y++){
        occupied[y]??=new Uint8Array(columns)
        occupied[y].fill(1,column,column+width)
      }
      placements.push({id:item.id,row,column,width,height})
      rows=Math.max(rows,row+height)
      placed=true
      break
    }
    if(!placed)break
  }
  return { columns, rows, placements }
}

export function paginateCounterGrid(items:CounterGridItem[],columns:number,rows=4) {
  const pages:ReturnType<typeof packCounterGrid>[]=[]
  let start=0
  do {
    const page=packCounterGrid(items.slice(start),columns,rows)
    pages.push(page)
    start+=page.placements.length
  } while(start<items.length)
  return pages
}
