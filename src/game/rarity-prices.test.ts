import { perfectGradeFloor } from './agency-pricing'
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { cardValue, gradedCardValue, gradeMultiplier, ownPackCard, revalueCard } from './valuation'
import { CURATED_PACKS } from './pack-catalog'
import { packProduct } from './catalog'
import { BOX_PACKS, openingContents } from './random'
import { popularityOf, POPULAR_POKEMON, priceReference, priceBasisLabel, PRICING_REVISION } from './market-prices'
import { createGame, gameReducer } from './engine'
import type { AgencyId, Card } from './types'

const card = (extra: Partial<Card> = {}): Card => ({ id:'sample', localId:'001', name:'モンメン', rarity:'C', image:'/images/eevee.webp', setId:'SV8a', setName:'SV8a', language:'ja', source:'TCGdex', ...extra })

describe('rarity and Pokemon popularity game pricing', () => {
  it.each([['C',1],['R',3],['RR',8],['AR',25],['SR',80],['SAR',250],['UR',500]])('sets a stable base price for %s', (rarity, value) => {
    expect(cardValue(card({rarity}))).toBe(value)
    expect(priceReference(card({rarity}))).toMatchObject({basis:'rarity',basePrice:value,popularityMultiplier:1})
  })
  it('prices higher rarities above lower rarities for the same Pokemon', () => {
    const prices=['C','R','RR','AR','SR','SAR','UR'].map(rarity=>cardValue(card({name:'ピカチュウ',rarity})))
    expect(prices.every((value,index)=>index===0||value>prices[index-1])).toBe(true)
  })
  it('uses the same price across non-premium series, languages, sources, IDs and print finishes', () => {
    const standard=card({name:'Pikachu',rarity:'SAR'})
    for(const extra of [{id:'opaque-12345',localId:'12345'}, {setId:'other',number:'999/999'}, {language:'zh-tw' as const,name:'皮卡丘'}, {name:'Pikachu (Master Ball Pattern)'}, {name:'Pikachu (Mirror Foil)'}, {source:'other'}]) {
      expect(cardValue({...standard,...extra})).toBe(625)
    }
  })
  it('revalues collectible prints once, while ordinary duplicates keep their original price', () => {
    const vintage=card({setId:'SM12a',rarity:'SR',name:'Pikachu'})
    expect(priceReference(vintage)).toMatchObject({basePrice:80,seriesMultiplier:35,popularityMultiplier:2.5,cny:7000})
    expect(cardValue({...vintage,rarity:'RR'})).toBe(20)
    expect(cardValue(card({setId:'S12a',rarity:'AR'}))).toBe(38)
    const old={...ownPackCard(vintage,'legacy',1),pricingRevision:'rarity-grade-floor-v3',value:200,costBasis:18}
    const repriced=revalueCard(old)
    expect(repriced).toMatchObject({value:7000,costBasis:18,pricingRevision:PRICING_REVISION})
    expect(revalueCard(repriced)).toBe(repriced)
    expect(gradedCardValue(vintage,10,'BGS')).toBe(28000)
  })
  it.each(CURATED_PACKS.slice(-2))('allows a typical $id box to cover procurement at retail value', pack => {
    const data=JSON.parse(readFileSync(new URL(`../../public/data/ja-${pack.id}.json`,import.meta.url),'utf8'))
    const product=packProduct(data.set),pool:Card[]=data.cards
    const values=new Map(pool.map(c=>[c.id,cardValue(c)]))
    const state={...createGame(),stock:{[product.id]:{...product,quantity:BOX_PACKS}}}
    const totals=Array.from({length:24},(_,i)=>{
      const opened=openingContents({...state,randomSeed:'loop-'+i},product.id,pool,BOX_PACKS)
      return opened.cards.reduce((n,c)=>n+values.get(c.id)!,0)
    }).sort((a,b)=>a-b)
    expect(totals[12]).toBeGreaterThan(BOX_PACKS*product.cost)
  })
  it.each(['イーブイex','Eevee','月亮伊布VMAX','ブラッキーex','Umbreon V - 085/069','ニンフィアex','Pikachu VMAX','ピカチュウex','皮卡丘'])('recognizes popular Eevee-family and Pikachu names: %s', name => {
    expect(cardValue(card({name,rarity:'SAR'}))).toBe(625)
    expect(priceReference(card({name})).popularityMultiplier).toBe(2.5)
  })
  it.each(['リザードンex','Charizard GX','噴火龍EX','かがやくリザードン','Mega Charizard X ex','MリザードンEX','レックウザVMAX'])('gives a threefold premium to %s', name => {
    expect(cardValue(card({name,rarity:'SAR'}))).toBe(750)
  })
  it.each(['サトシのピカチュウ','Ash’s Pikachu','小智的皮卡丘','Surfing Pikachu VMAX','光辉喷火龙'])('handles owner, special and regional labels: %s', name => {
    expect(popularityOf(card({name})).multiplier).toBeGreaterThanOrEqual(2)
  })
  it('applies configured bonuses to all aliases without cumulative team bonuses', () => {
    for(const pokemon of POPULAR_POKEMON) for(const name of pokemon.aliases) {
      expect(cardValue(card({name,rarity:'SR'}))).toBe(80*pokemon.multiplier)
      expect(popularityOf(card({name})).pokemon).toContain(pokemon.name)
    }
    expect(cardValue(card({name:'Charizard & Pikachu-GX',rarity:'SR'}))).toBe(240)
    expect(popularityOf(card({name:'イーブイ&カビゴンGX'})).multiplier).toBe(2.5)
    expect(popularityOf(card({name:'ミュウツーGX'})).pokemon).toEqual(['超梦'])
  })
  it.each(['Pikachu Fan Club','Charizard Spirit Link','Eevee Heroes','NotPikachu','Pikachusaurus','皮卡丘的朋友','リザードンソウルリンク'])('does not give a premium to a name merely mentioning a Pokemon: %s', name => {
    expect(popularityOf(card({name})).multiplier).toBe(1)
    expect(cardValue(card({name,rarity:'SR'}))).toBe(80)
  })
  it('uses existing game rarity inference for incomplete sources', () => {
    expect(priceReference(card({rarity:undefined,localId:'237'}))).toMatchObject({tier:'gold',tierBasis:'series',cny:500})
    expect(priceReference(card({rarity:'None',name:'ブラッキーex',localId:'999'}))).toMatchObject({tier:'double',tierBasis:'name',cny:20})
    expect(priceReference(card({rarity:undefined,localId:'12345',setId:'unknown'}))).toMatchObject({tier:'common',tierBasis:'unknown',cny:1})
  })
  it('applies the same grade multiplier to popular cards without compounding', () => {
    for(const rarity of ['C','RR','SR','SAR','UR']) for(const grade of [6,7,8,9,9.5,10]) for(const agency of ['CCIC','PCG','CGC','BGS','PSA'] as AgencyId[]) {
      const normal=cardValue(card({rarity}))
      for(const name of ['Eevee','Charizard','Lucario']) {
        const price=gradedCardValue(card({name,rarity}),grade,agency)
        const ungraded = cardValue(card({name,rarity}))
        expect(ungraded / normal).toBeGreaterThanOrEqual(2)
        expect(ungraded / normal).toBeLessThanOrEqual(3)
        const perfect = Math.max(perfectGradeFloor(agency), ungraded * gradeMultiplier(10,agency))
        expect(price).toBe(Math.max(1, Math.round(grade>9 ? ungraded+(grade-9)*(perfect-ungraded) : ungraded*gradeMultiplier(grade,agency))))
        expect(gradedCardValue({...card({name,rarity}),value:999999} as Card,grade,agency)).toBe(price)
      }
    }
    const sample = card({name:'Eevee',rarity:'SR'})
    expect([1, 3, 5, 7, 9].map(score => gradedCardValue(sample,score))).toEqual([10,58,105,153,200])
    expect(gradedCardValue(sample,9.5,'CGC')).toBe(350)
    expect(gradedCardValue(sample,10,'CCIC')).toBe(400)
    expect(gradedCardValue(sample,10,'PSA')).toBe(650)
    expect(gradedCardValue(card(),10,'PSA')).toBe(650)
    expect(gradedCardValue(card(),10,'BGS')).toBe(800)
  })
  it('changes owned-card prices without changing wear or creating fake pack cards', () => {
    const first=ownPackCard(card({name:'Eevee',rarity:'SAR'}),'first',1),second=ownPackCard(card({name:'Eevee',rarity:'SAR'}),'second',1)
    expect(first.value).toBe(second.value)
    expect(first.condition).not.toEqual(second.condition)
    expect(first.authenticity?.counterfeit).toBe(false)
    expect(first.pricingRevision).toBe(PRICING_REVISION)
    expect(priceBasisLabel(first)).toBe('人气加成 ×2.5')
  })
  it('assigns finite whole-yuan prices to every bundled pool', () => {
    for(const file of ['ja-SV8a','ja-S12a','ja-S8b','ja-SV2a','ja-S6a','ja-SM11b','ja-SM12a','zh-tw-S6a']) {
      const data=JSON.parse(readFileSync(new URL(`../../public/data/${file}.json`,import.meta.url),'utf8'))
      expect(data.cards.every((c:Card)=>Number.isSafeInteger(cardValue(c))&&cardValue(c)>0)).toBe(true)
    }
  })
  it('keeps ordinary purchases and auction increments suitable for low-price cards', () => {
    const s=gameReducer(createGame(),{type:'PREPARE_BUSINESS',pool:[card()],rolls:[.5],id:'low-price'})
    expect(s.business!.offers.every(offer=>offer.asking<5)).toBe(true)
    expect(s.business!.auction.currentBid).toBeLessThan(5)
    expect(s.business!.auction.increment).toBe(1)
  })
})
