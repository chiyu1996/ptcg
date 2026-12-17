import { describe, expect, it } from 'vitest'
import { counterFootprint, packCounterGrid, paginateCounterGrid } from './counter-grid'

describe('counter grid', () => {
  it('paginates all stock into fixed-height cabinets without losing or shrinking listings',()=>{
    const items=Array.from({length:70},(_,i)=>({id:`listing-${i}`,graded:i%3===0}))
    for(const columns of [12,20,36]){
      const pages=paginateCounterGrid(items,columns)
      expect(pages.length).toBeGreaterThan(1)
      expect(pages.flatMap(p=>p.placements.map(p=>p.id))).toEqual(items.map(i=>i.id))
      for(const page of pages){expect(page.rows).toBe(4);for(const item of page.placements)expect(item).toMatchObject(counterFootprint(items.find(i=>i.id===item.id)!.graded))}
    }
  })
  it('reserves six cells for raw cards and twelve for slabs', () => {
    expect(counterFootprint(false)).toEqual({ width: 2, height: 3 })
    expect(counterFootprint(true)).toEqual({ width: 3, height: 4 })
  })
  it('requires a contiguous rectangle, even when enough cells remain in the cabinet',()=>{
    const raw={id:'card',graded:false}, slab={id:'graded',graded:true}
    // In a 4×5 cabinet, the first slab occupies the upper left 3×4. Eight
    // cells are empty, but none can accommodate a 2×3 rectangle.
    expect(packCounterGrid([slab,raw],4,5).placements.map(p=>p.id)).toEqual(['graded'])
    expect(paginateCounterGrid([slab,raw],4,5).map(page=>page.placements[0].id)).toEqual(['graded','card'])
  })
  it('packs mixed cards without overlap and expands for large visits', () => {
    const items = Array.from({ length: 40 }, (_, i) => ({ id: String(i), graded: i % 3 === 0 }))
    const grid = packCounterGrid(items)
    const cells = new Set<string>()
    for (const p of grid.placements) {
      expect(p.column + p.width).toBeLessThanOrEqual(grid.columns)
      expect(p.row + p.height).toBeLessThanOrEqual(grid.rows)
      for (let y = p.row; y < p.row + p.height; y++) for (let x = p.column; x < p.column + p.width; x++) {
        const key = `${x},${y}`
        expect(cells.has(key)).toBe(false)
        cells.add(key)
      }
    }
    expect(grid.placements).toHaveLength(items.length)
    expect(grid.rows).toBeGreaterThan(4)
    expect(packCounterGrid(items)).toEqual(grid)
  })
  it('wraps a slab to the next available space rather than shrinking its footprint', () => {
    const grid = packCounterGrid([{ id: 'a', graded: false }, { id: 'b', graded: true }], 4)
    expect(grid.placements[1]).toEqual({ id: 'b', column: 0, row: 3, width: 3, height: 4 })
    expect(grid.rows).toBe(7)
    expect(packCounterGrid([]).rows).toBe(4)
    expect(() => packCounterGrid([], 2)).toThrow()
  })
})
