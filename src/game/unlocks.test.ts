import { describe, expect, it } from 'vitest'
import { ENCYCLOPEDIA_ARTICLES, visibleEncyclopediaArticles } from '../data/encyclopedia'
import { createGame } from './engine'
import { LEVEL_THRESHOLDS } from './progression'
import { featureUnlocked, guidesForLevels, pageUnlocked } from './unlocks'

const shop=(level:number,revenue=60000)=>({...createGame(),xp:LEVEL_THRESHOLDS[level-1],revenue})
describe('progressive feature discovery',()=>{
  it('keeps normal opening available and unlocks instant boxes at shop level 3 without a sales requirement',()=>{
    expect(pageUnlocked(shop(1,0),'packs')).toBe(true)
    expect(featureUnlocked(shop(1),'instantBox')).toBe(false)
    expect(featureUnlocked({...shop(2),xp:LEVEL_THRESHOLDS[2]-1},'instantBox')).toBe(false)
    expect(featureUnlocked(shop(3,0),'instantBox')).toBe(true)
    expect(featureUnlocked(shop(7),'instantBox')).toBe(true)
    expect(guidesForLevels(2,3).some(g=>g.title.includes('一键开盒'))).toBe(true)
    expect(guidesForLevels(3,4).some(g=>g.title.includes('一键开盒'))).toBe(false)
  })
  it('hides unavailable destinations and respects the grading revenue requirement',()=>{
    const s=shop(1)
    expect(pageUnlocked(s,'operations')).toBe(false);expect(pageUnlocked(s,'grading')).toBe(false)
    expect(pageUnlocked(s,'shelves')).toBe(true)
    expect(featureUnlocked(shop(2),'afterHours')).toBe(true);expect(featureUnlocked(shop(2),'staff')).toBe(true)
    expect(featureUnlocked(shop(2),'cashier')).toBe(false)
    expect(featureUnlocked(shop(3),'cashier')).toBe(true);expect(featureUnlocked(shop(3),'appraiser')).toBe(true)
    expect(featureUnlocked(shop(3,2999),'grading')).toBe(false);expect(featureUnlocked(shop(3,3000),'grading')).toBe(true)
    expect(featureUnlocked(shop(3),'restoration')).toBe(false);expect(featureUnlocked(shop(3),'shelfAutomation')).toBe(false)
    expect(featureUnlocked(shop(4),'restoration')).toBe(true);expect(featureUnlocked(shop(4),'shelfAutomation')).toBe(true)
    expect(featureUnlocked(shop(4),'forger')).toBe(false);expect(featureUnlocked(shop(5),'forger')).toBe(true)
  })
  it('introduces only the levels crossed, with valid handbook destinations',()=>{
    expect(guidesForLevels(2,3).map(g=>g.level)).toEqual([3,3])
    expect(guidesForLevels(7,7)).toEqual([])
    for(const g of guidesForLevels(1,7)){
      expect(ENCYCLOPEDIA_ARTICLES.some(a=>a.id===g.article)).toBe(true)
      expect(pageUnlocked(shop(g.level),g.page)).toBe(true)
    }
  })
  it('grows handbook chapters, roles and agency tables without altering complete source articles',()=>{
    const before=JSON.stringify(ENCYCLOPEDIA_ARTICLES)
    const level1=visibleEncyclopediaArticles(shop(1)),level2=visibleEncyclopediaArticles(shop(2)),level3=visibleEncyclopediaArticles(shop(3))
    for(const id of ['auction','blind-box','staff','grading','restoration'])expect(level1.some(a=>a.id===id)).toBe(false)
    expect(level1.some(a=>a.id==='resident')).toBe(true)
    for(const a of level1)expect(JSON.stringify({...a,related:[]})).not.toMatch(/拍卖|盲盒|评级|送评|收银员|鉴定师|修复|制假员|理货|自动补货|自动定价|导购|雇佣|招募/)
    for(const id of ['auction','blind-box','staff'])expect(level2.some(a=>a.id===id)).toBe(true)
    expect(level2.find(a=>a.id==='staff')?.sections[0].table?.rows.map(r=>r[0])).toEqual(['导购'])
    expect(level2.find(a=>a.id==='blind-box')?.sections[0].paragraphs?.[0]).toContain('12 张封装 10 分真卡')
    expect(level3.find(a=>a.id==='grading')?.sections[0].table?.rows.map(r=>r[0])).toEqual(['CCIC'])
    expect(JSON.stringify(level3.find(a=>a.id==='grading'))).not.toMatch(/PCG|CGC|BGS|PSA|修复|伪装/)
    for(const [level,names]of [[4,['CCIC','PCG']],[5,['CCIC','PCG','CGC']],[6,['CCIC','PCG','CGC','BGS']],[7,['CCIC','PCG','CGC','BGS','PSA']]] as const)expect(visibleEncyclopediaArticles(shop(level)).find(a=>a.id==='grading')?.sections[0].table?.rows.map(r=>r[0])).toEqual(names)
    expect(JSON.stringify(ENCYCLOPEDIA_ARTICLES)).toBe(before)
  })
})
