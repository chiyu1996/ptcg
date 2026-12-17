import { describe, expect, it } from 'vitest'
import { deflateSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import catalog from '../data/trainer-sprites.json'
import fronts from '../data/trainer-front-sprites.json'
import standing from '../data/trainer-standing-sprites.json'
// @ts-expect-error Node-only asset tool is tested here, outside the frontend source tree.
import { inspectTrainerPng, trainerCandidates } from '../../scripts/trainer-assets.mjs'

function png(width=2,height=2,rows=[0,0,0,0,0,0,0,0,0,0,255,80,40,255,0,0,0,0]) {
  const chunk=(name:string,bytes:Buffer)=>{const n=Buffer.alloc(4);n.writeUInt32BE(bytes.length);return Buffer.concat([n,Buffer.from(name),bytes,Buffer.alloc(4)])}
  const header=Buffer.alloc(13);header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=8;header[9]=6
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('IDAT',deflateSync(Buffer.from(rows))),chunk('IEND',Buffer.alloc(0))])
}
describe('verified trainer assets',()=>{
  it('ships 400 unique front-standing portraits with the same feet baseline',()=>{
    expect(standing.pose).toBe('front-standing')
    expect(standing.sprites.map(s=>s.id)).toEqual(catalog.sprites.map(s=>s.id))
    const visible=new Set<string>()
    for(const sprite of standing.sprites){
      const bytes=readFileSync(new URL(`../../public/trainers/standing/${sprite.id}.png`,import.meta.url))
      expect(inspectTrainerPng(bytes)).toMatchObject({width:64,height:112,bounds:sprite.bounds,sha256:sprite.sha256,visualHash:sprite.visualHash})
      expect(sprite.bounds[1]+sprite.bounds[3]).toBe(110)
      visible.add(sprite.visualHash)
    }
    expect(visible.size).toBe(400)
  })
  it('ships a distinct front-standing image for every saved trainer identity',()=>{
    expect(fronts.pose).toBe('south-standing')
    expect(fronts.sprites.map(s=>s.id)).toEqual(catalog.sprites.map(s=>s.id))
    const visible=new Set<string>()
    for(const sprite of fronts.sprites){
      const bytes=readFileSync(new URL(`../../public/trainers/front/${sprite.id}.png`,import.meta.url))
      const verified=inspectTrainerPng(bytes)
      expect(verified).toMatchObject({width:sprite.width,height:sprite.height,bounds:sprite.bounds,sha256:sprite.sha256})
      expect(sprite.crop[0]).toBe(0);expect(sprite.crop[1]).toBe(0);expect(sprite.crop[2]).toBe(16)
      expect(sprite.source).toMatch(/^https:\/\/github.com\/pret\/poke(emerald|firered)\/blob\//)
      visible.add(verified.visualHash)
    }
    expect(visible.size).toBe(fronts.sprites.length)
  })
  it('accepts only safe single-character canonical PNG links and spreads the selection',()=>{
    const html=['red.png','red-gen1.png','red-masters.png','acetrainercouple.png','twins.png','unknown.png','backersf.png','preschoolers.png','bellepa.png','../secret.png','https://bad.test/a.png','cynthia.png','red.png'].map(n=>`<a href="${n}">x</a>`).join('')
    expect(new Set(trainerCandidates(html))).toEqual(new Set(['red','cynthia']))
  })
  it('computes nontransparent bounds and rejects HTML instead of treating it as art',()=>{
    expect(inspectTrainerPng(png())).toMatchObject({width:2,height:2,bounds:[0,1,1,1]})
    expect(()=>inspectTrainerPng(Buffer.from('<!doctype html>'))).toThrow()
  })
  it('rejects empty and excessively sized images',()=>{
    expect(()=>inspectTrainerPng(png(2,2,Array(18).fill(0)))).toThrow()
    expect(()=>inspectTrainerPng(png(10000,10000))).toThrow()
  })
  it('ships every manifest file locally with the verified bytes and visible pixels',()=>{
    for(const sprite of catalog.sprites){
      const bytes=readFileSync(new URL(`../../public/trainers/${sprite.id}.png`,import.meta.url))
      expect(inspectTrainerPng(bytes)).toEqual({width:sprite.width,height:sprite.height,bounds:sprite.bounds,sha256:sprite.sha256,visualHash:sprite.visualHash})
    }
  })
})
