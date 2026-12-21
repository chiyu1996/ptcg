import { skillLevel } from './owner'
import type { GameState, OwnedCard } from './types'

export function newAchievements() {
  return { forged:0, caught:0, passed:0, bestSale:0, turnover:0, graded:0, streak:0, bestStreak:0,
    agencyCaught:0, agencyPassed:0, weeklySold:0, unlocked:{} as Record<string,number> }
}
export type Achievements = ReturnType<typeof newAchievements>
// These totals already persist in the save. Read them directly for both unlocking and display.
export function achievementProgress(s:GameState, a=s.achievements??newAchievements()) {
  const {weeklySold=0}=a
  return {
    ...a, weeklySold,
    packsOpened:s.packsOpened,
    prints:s.discoveries?.length??0,
    shopLevel:s.premises?.tier??1,
    tradeLevel:skillLevel(s.owner?.conversationXp??0),
    charmLevel:skillLevel(s.owner?.charmXp??0),
    appraisalLevel:skillLevel(s.owner?.appraisalXp??0),
  }
}
type Metric = Exclude<keyof ReturnType<typeof achievementProgress>,'unlocked'>
type Badge = { id:string; name:string; hint:string; metric:Metric; target:number; category:string }
const badge=(category:string,metric:Metric,target:number,name:string,hint:string):Badge=>({id:metric+'-'+target,category,metric,target,name,hint})
export const badges:Badge[]=[
  ...[1,20,100,500].map((v,i)=>badge('开包','packsOpened',v,['初次拆封','拆满一盒','百包常客','拆包老手'][i],'累计打开 '+v+' 包卡牌')),
  ...[10,100,500].map((v,i)=>badge('图鉴','prints',v,['图鉴起步','百图收藏家','博览五百'][i],'图鉴累计收录 '+v+' 种日版真卡')),
  ...[100,1000,10000,100000].map((v,i)=>badge('生意','bestSale',v+1,['小赚一笔','千金一掷','一张抵万金','天价成交'][i],'单卡成交超过 ¥'+v.toLocaleString('zh-CN'))),
  ...[100,1000,10000,100000,1000000].map((v,i)=>badge('生意','turnover',v,['开张大吉','小有名气','日进斗金','门庭若市','百万卡商'][i],'累计成交额 ¥'+v.toLocaleString('zh-CN'))),
  ...[2,4,7].map((v,i)=>badge('店铺','shopLevel',v,['乔迁之喜','街区名店','云端之巅'][i],'迁店至 Lv.'+v)),
  badge('店长','tradeLevel',5,'谈判高手','交易达到 Lv.5'),
  badge('店长','charmLevel',5,'人气店长','魅力达到 Lv.5'),
  badge('店长','appraisalLevel',5,'独具慧眼','品鉴达到 Lv.5'),
  badge('拍卖','weeklySold',1,'一锤定音','主题拍卖首次卖出卡牌'),
  badge('拍卖','weeklySold',10,'拍场常客','主题拍卖累计卖出 10 张卡'),
  ...[1,10,100,1000].map((v,i)=>badge('评级','graded',v,['第一张证书','小试身手','百张成册','千张有证'][i],'评级通过 '+v+' 张')),
  ...[1,3,8].map((v,i)=>badge('评级','bestStreak',v,['无可挑剔','帽子戏法','八连满分'][i],v===1?'首次评级 10 分':'连续 '+v+' 张评级 10 分')),
  badge('暗线','forged',1,'改头换面','首次完成制假'),
  badge('暗线','caught',1,'当场穿帮','售假首次被顾客识破'),
  badge('暗线','passed',1,'瞒天过海','首次售出未被识破的假卡'),
  badge('暗线','agencyCaught',1,'打回原形','假卡首次被评级机构识破'),
  badge('暗线','agencyPassed',1,'鱼目混珠','假卡首次通过评级'),
]
export function validAchievements(s:GameState){
  const a=s.achievements
  if(!a)return false
  const progress=achievementProgress(s)
  return Object.keys(newAchievements()).every(k=>k==='unlocked'||Number.isSafeInteger(progress[k as Metric])&&progress[k as Metric]>=0)
    && a.streak<=a.bestStreak && a.bestStreak<=a.graded && a.bestSale<=a.turnover
    && !!a.unlocked && typeof a.unlocked==='object'&&!Array.isArray(a.unlocked)
    && Object.entries(a.unlocked).every(([id,d])=>Number.isSafeInteger(d)&&d>0&&d<=s.day&&badges.some(b=>b.id===id&&progress[b.metric]>=b.target))
}
function update(s:GameState,apply?:(a:Achievements)=>void) {
  const a={...newAchievements(),...s.achievements}
  apply?.(a)
  const progress=achievementProgress(s,a)
  let changed=false
  for(const b of badges){
    if(a.unlocked[b.id]||progress[b.metric]<b.target)continue
    if(!changed)a.unlocked={...a.unlocked}
    a.unlocked[b.id]=s.day
    changed=true
  }
  return changed||apply?{...s,achievements:a}:s
}
export function restoreAchievements(s:GameState) {
  if(s.achievements?.weeklySold!==undefined)return update(s)
  // Recover only documented sales. An ordinary sale entry can represent a whole batch,
  // whereas each auction receipt is the gross price of one card.
  return update(s,a=>{
    let fees=0,auctionTotal=0
    for(const day of s.finance?.days??[])for(const entry of day.entries){
      if(!Number.isSafeInteger(entry.amount))continue
      if(entry.kind==='auction-fee'&&entry.amount<0)fees-=entry.amount
      if(entry.kind!=='auction-sale'||entry.amount<=0)continue
      a.weeklySold++
      auctionTotal+=entry.amount
      a.bestSale=Math.max(a.bestSale,entry.amount)
    }
    // Revenue excludes auction fees. Take the highest supported total without double counting.
    a.turnover=Math.min(Number.MAX_SAFE_INTEGER,Math.max(a.turnover,auctionTotal,Math.floor(s.revenue)+fees))
  })
}
export function recordBulkSale(s:GameState,revenue:number,best:number,passed:number,caught:number){
  return update(s,a=>{
    a.turnover+=revenue
    a.bestSale=Math.max(a.bestSale,best)
    a.passed+=passed
    a.caught+=caught
  })
}
export function recordSale(s:GameState,price:number,card?:OwnedCard,source:'shop'|'weekly'='shop'){
  return update(s,a=>{
    a.turnover+=price
    a.bestSale=Math.max(price,a.bestSale)
    if(source==='weekly')a.weeklySold++
    if(card?.fakeSlab||card?.authenticity?.counterfeit&&!card.authenticity.certified)a.passed++
  })
}
export function recordMilestones(before:GameState,next:GameState,type:string){
  if(type==='NEXT_DAY'&&next.day>before.day){
    // A replica label counts as workshop work only. Only real agency returns affect grade streaks.
    const forged=before.commissions?.jobs.filter(j=>j.dueDay<=next.day&&(j.kind==='disguise'||j.kind==='fakeSlab')).length??0
    const grades=before.gradingJobs.filter(j=>!j.balanceDue&&j.dueDay<=next.day)
    if(!forged&&!grades.length)return update(next)
    return update(next,a=>{
      a.forged+=forged
      for(const job of grades){
        if(job.card.authenticity?.counterfeit)a[job.rejected?'agencyCaught':'agencyPassed']++
        if(!job.rejected)a.graded++
        a.streak=!job.rejected&&job.grade===10?a.streak+1:0
        a.bestStreak=Math.max(a.streak,a.bestStreak)
      }
    })
  }
  if(next.reception?.active?.result==='exposed'&&before.reception?.active?.stage==='negotiating')return update(next,a=>a.caught++)
  const sale=next.customerVisits?.at(-1)
  if(sale?.purchased&&(next.customerVisits?.length??0)>(before.customerVisits?.length??0)){
    const listing=before.listings.find(l=>l.id===sale.listingId)
    if(listing?.card)return recordSale(next,type==='CUSTOMER_VISIT'?listing.price:next.reception?.active?.offer??sale.amount,listing.card)
  }
  if(next.packsOpened!==before.packsOpened||next.discoveries!==before.discoveries||
    next.premises!==before.premises||next.owner!==before.owner)return update(next)
  return next
}
