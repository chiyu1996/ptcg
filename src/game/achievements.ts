import type { GameState, OwnedCard } from './types'

export function newAchievements() {
  return { forged:0, caught:0, passed:0, bestSale:0, turnover:0, graded:0, streak:0, bestStreak:0,
    agencyCaught:0, agencyPassed:0, unlocked:{} as Record<string,number> }
}
export type Achievements = ReturnType<typeof newAchievements>
type Metric = Exclude<keyof Achievements,'unlocked'>
type Badge = { id:string; name:string; hint:string; metric:Metric; target:number; category:string }
const badge=(category:string,metric:Metric,target:number,name:string,hint:string):Badge=>({id:metric+'-'+target,category,metric,target,name,hint})
export const badges:Badge[]=[
  ...[100,1000,10000,100000].map((v,i)=>badge('生意','bestSale',v+1,['小赚一笔','千金一掷','一张抵万金','天价成交'][i],'单卡成交超过 ¥'+v.toLocaleString('zh-CN'))),
  ...[100,1000,10000,100000,1000000].map((v,i)=>badge('生意','turnover',v,['开张大吉','小有名气','日进斗金','门庭若市','百万卡商'][i],'累计成交额 ¥'+v.toLocaleString('zh-CN'))),
  ...[1,10,100,1000].map((v,i)=>badge('评级','graded',v,['第一张证书','小试身手','百张成册','千张有证'][i],'评级返件 '+v+' 张')),
  ...[1,3,8].map((v,i)=>badge('评级','bestStreak',v,['无可挑剔','帽子戏法','八连满分'][i],v===1?'首次评级 10 分':'连续 '+v+' 张评级 10 分')),
  badge('暗线','forged',1,'改头换面','首次完成制假'),
  badge('暗线','caught',1,'当场穿帮','售假首次被顾客识破'),
  badge('暗线','passed',1,'瞒天过海','首次售出未被识破的假卡'),
  badge('暗线','agencyCaught',1,'打回原形','假卡首次被评级机构识破'),
  badge('暗线','agencyPassed',1,'鱼目混珠','假卡首次通过评级'),
]
export function validAchievements(a:Achievements,day:number){
  return !!a && Object.keys(newAchievements()).every(k=>k==='unlocked'||Number.isSafeInteger(a[k as Metric])&&a[k as Metric]>=0)
    && a.streak<=a.bestStreak && a.bestStreak<=a.graded && a.bestSale<=a.turnover
    && !!a.unlocked && typeof a.unlocked==='object'&&!Array.isArray(a.unlocked)
    && Object.entries(a.unlocked).every(([id,d])=>Number.isSafeInteger(d)&&d>0&&d<=day&&badges.some(b=>b.id===id&&a[b.metric]>=b.target))
}
function update(s:GameState,apply:(a:Achievements)=>void) {
  const a={...(s.achievements??newAchievements()),unlocked:{...s.achievements?.unlocked}}
  apply(a)
  for(const b of badges) if(a[b.metric]>=b.target)a.unlocked[b.id]??=s.day
  return {...s,achievements:a}
}
export function recordBulkSale(s:GameState,revenue:number,best:number,passed:number,caught:number){
  return update(s,a=>{
    a.turnover+=revenue
    a.bestSale=Math.max(a.bestSale,best)
    a.passed+=passed
    a.caught+=caught
  })
}
export function recordSale(s:GameState,price:number,card?:OwnedCard){
  return update(s,a=>{
    a.turnover+=price
    a.bestSale=Math.max(price,a.bestSale)
    if(card?.fakeSlab||card?.authenticity?.counterfeit&&!card.authenticity.certified)a.passed++
  })
}
export function recordMilestones(before:GameState,next:GameState,type:string){
  if(type==='NEXT_DAY'&&next.day>before.day){
    // A replica label counts as workshop work only. Only real agency returns affect grade streaks.
    const forged=before.commissions?.jobs.filter(j=>j.dueDay<=next.day&&(j.kind==='disguise'||j.kind==='fakeSlab')).length??0
    const grades=before.gradingJobs.filter(j=>!j.balanceDue&&j.dueDay<=next.day)
    if(!forged&&!grades.length)return next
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
  if(type==='ADVANCE_WEEKLY_AUCTION'){
    const sold=next.weeklyAuction?.lots.find((l,i)=>l.status==='sold'&&before.weeklyAuction?.lots[i].status!=='sold')
    if(sold?.gross)return recordSale(next,sold.gross,sold.card)
  }
  if(next.reception?.active?.result==='exposed'&&before.reception?.active?.stage==='negotiating')return update(next,a=>a.caught++)
  const sale=next.customerVisits?.at(-1)
  if(sale?.purchased&&(next.customerVisits?.length??0)>(before.customerVisits?.length??0)){
    const listing=before.listings.find(l=>l.id===sale.listingId)
    if(listing?.card)return recordSale(next,type==='CUSTOMER_VISIT'?listing.price:next.reception?.active?.offer??sale.amount,listing.card)
  }
  return next
}
