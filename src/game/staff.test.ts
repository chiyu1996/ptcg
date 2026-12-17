import { describe, expect, it } from 'vitest'
import { createGame, gameReducer, ownCard } from './engine'
import { ownerCraftRemaining, ownerOf } from './owner'
import { validateSave } from './storage'
import { activeStaff, appraisalOption, appraiserStamina, consumeStaffUse, guideBonus, prepareStaffDay, repairRemaining, staffOf, staffReducer, validStaff } from './staff'
import type { Card, CounterCustomer, GameAction, GameState, OwnedCard, StaffRole, StaffState } from './types'

const raw: Card = { id:'staff-card', localId:'001', name:'伊布', image:'/eevee.webp', setId:'test', setName:'测试卡组', language:'zh-tw', source:'test' }
const start = (): GameState => ({ ...createGame(), xp:60000, cash:30000, listings:[] })
const card = (uid:string, fake=false, quality:1|2|3=1): OwnedCard => ({ ...ownCard(raw,uid,1), authenticity:{ counterfeit:fake, quality, assessment:'unverified' } })
const act = (s:GameState,a:GameAction) => staffReducer(s,a) ?? s
const hire = (s:GameState,role:StaffRole) => act(s,{type:'HIRE_STAFF',role,id:`hire-${role}`})
const staff = (day=1): StaffState => ({ members:[{role:'restorer',name:'修复员',hiredDay:1,paidDay:1}], highPriceThreshold:300,day,uses:{} })
const seller = (offerId:string): CounterCustomer => ({id:`guest-${offerId}`,kind:'sell',customer:0,insight:2,scrutiny:.5,offerId,stage:'negotiating',attempts:0,rapport:0,chatted:false,offer:300,message:'请鉴定'})

describe('staff employment and wages',()=>{
  it('defaults old saves to no staff and no benefits',()=>{
    const s=start()
    expect(staffOf(s)).toEqual({members:[],highPriceThreshold:300,day:1,uses:{}})
    expect(guideBonus(s)).toBe(0)
    expect(repairRemaining(s)).toBe(0)
    expect(prepareStaffDay(s)).toBe(s)
  })
  it.each([
    ['guide',1000,680], ['cashier',3000,1120], ['appraiser',3000,1120], ['restorer',7000,1780], ['forger',15000,2860],
  ] as const)('requires the correct level and charges hiring plus today wage for %s',(role,xp,cost)=>{
    const locked={...start(),xp:xp-1}
    expect(hire(locked,role)).toBe(locked)
    const base={...start(),xp},n=hire(base,role)
    expect(n.cash).toBe(30000-cost)
    expect(activeStaff(n,role)).toMatchObject({role,hiredDay:1,paidDay:1})
    expect(n.finance?.days.find(d=>d.day===1)?.expenses).toBe(cost)
    expect(hire(n,role)).toBe(n)
    expect(act(n,{type:'HIRE_STAFF',role,id:'duplicate-role'})).toBe(n)
    const poor={...base,cash:cost-1}
    expect(hire(poor,role)).toBe(poor)
  })
  it('pays wages once each day, resets quotas, and persists idempotence without action history',()=>{
    const s={...hire(hire(start(),'guide'),'restorer'),day:2,staff:{...staffOf(hire(hire(start(),'guide'),'restorer')),uses:{restorer:3}}}
    const next=prepareStaffDay(s)
    expect(next.cash).toBe(s.cash-260)
    expect(next.staff?.uses).toEqual({})
    expect(guideBonus(next)).toBe(2)
    expect(repairRemaining(next)).toBe(3)
    expect(next.finance?.days.find(d=>d.day===2)?.expenses).toBe(260)
    const saved={...next,processed:[]}
    expect(prepareStaffDay(saved)).toBe(saved)
  })
  it('pauses an unaffordable employee and resumes for only that day wage',()=>{
    const s={...hire(start(),'appraiser'),day:2,cash:100}
    const unpaid=prepareStaffDay(s)
    expect(unpaid.cash).toBe(100)
    expect(activeStaff(unpaid,'appraiser')).toBeUndefined()
    const funded={...unpaid,cash:150},paid=act(funded,{type:'HIRE_STAFF',role:'appraiser',id:'resume'})
    expect(paid.cash).toBe(30)
    expect(activeStaff(paid,'appraiser')).toMatchObject({hiredDay:1,paidDay:2})
    expect(prepareStaffDay(paid)).toBe(paid)
  })
  it('still settles new-day wages after an employee setting reset the quota day',()=>{
    const hired=hire(hire(start(),'guide'),'appraiser')
    const changed=act({...hired,day:2},{type:'SET_STAFF_THRESHOLD',amount:350,id:'early-setting'})
    expect(changed.staff?.day).toBe(2)
    const paid=prepareStaffDay(changed)
    expect(paid.cash).toBe(changed.cash-200)
    expect(paid.staff?.members.every(m=>m.paidDay===2)).toBe(true)
    expect(prepareStaffDay(paid)).toBe(paid)
  })
  it('firing stops benefits without refund and preserves spent quotas through rehire',()=>{
    const s=consumeStaffUse(hire(start(),'restorer'),'restorer')
    const fired=act(s,{type:'FIRE_STAFF',role:'restorer',id:'fire'})
    expect(fired.cash).toBe(s.cash)
    expect(repairRemaining(fired)).toBe(0)
    const rehired=act(fired,{type:'HIRE_STAFF',role:'restorer',id:'rehire'})
    expect(repairRemaining(rehired)).toBe(2)
    expect(rehired.cash).toBe(fired.cash-1780)
    expect(act(rehired,{type:'FIRE_STAFF',role:'restorer',id:'rehire'})).toBe(rehired)
  })
  it('accepts only positive whole cash thresholds up to one million',()=>{
    const s=start()
    for(const amount of [0,-1,1.5,NaN,Infinity,1_000_001])expect(act(s,{type:'SET_STAFF_THRESHOLD',amount,id:'bad'})).toBe(s)
    const n=act(s,{type:'SET_STAFF_THRESHOLD',amount:1000000,id:'threshold'})
    expect(n.staff?.highPriceThreshold).toBe(1000000)
    expect(n.processed).toContain('threshold')
    expect(act(n,{type:'SET_STAFF_THRESHOLD',amount:1,id:'threshold'})).toBe(n)
  })
  it('consumes only active employee quotas and caps repair at three uses',()=>{
    const s=start()
    expect(consumeStaffUse(s,'restorer')).toBe(s)
    let n=hire(s,'restorer')
    for(let i=0;i<3;i++)n=consumeStaffUse(n,'restorer')
    expect(repairRemaining(n)).toBe(0)
    expect(consumeStaffUse(n,'restorer')).toBe(n)
    expect(repairRemaining({...n,day:2})).toBe(0)
    expect(repairRemaining(prepareStaffDay({...n,day:2}))).toBe(3)
  })
})

describe('staff appraisal',()=>{
  it('uses skill two without owner stamina or XP, preserves hidden truth and fixed defects',()=>{
    const s={...hire(start(),'appraiser'),cards:[card('hard',true,3)]},before=s.cards[0]
    const n=act(s,{type:'STAFF_APPRAISE',uid:'hard',id:'check'})
    expect(n.cards[0].authenticity).toEqual({counterfeit:true,quality:3,assessment:'uncertain',checkedLevel:2})
    expect(n.cards[0].condition).toEqual(before.condition)
    expect(n.owner).toEqual(s.owner)
    expect(n.cash).toBe(s.cash)
    expect(n.staff?.uses.appraiser).toBe(1)
    expect(act(n,{type:'STAFF_APPRAISE',uid:'hard',id:'again'})).toBe(n)
    expect(act(n,{type:'STAFF_APPRAISE',uid:'missing',id:'invalid'})).toBe(n)
  })
  it('caps appraisal at six per day and blocks inactive employees',()=>{
    let s={...hire(start(),'appraiser'),cards:Array.from({length:7},(_,i)=>card(`c${i}`))}
    for(let i=0;i<6;i++)s=act(s,{type:'STAFF_APPRAISE',uid:`c${i}`,id:`check${i}`})
    expect(s.staff?.uses.appraiser).toBe(6)
    expect(act(s,{type:'STAFF_APPRAISE',uid:'c6',id:'seventh'})).toBe(s)
    expect(act({...s,day:2},{type:'STAFF_APPRAISE',uid:'c6',id:'unpaid'}).cards[6].authenticity?.assessment).toBe('unverified')
    const next=prepareStaffDay({...s,day:2})
    expect(act(next,{type:'STAFF_APPRAISE',uid:'c6',id:'tomorrow'}).cards[6].authenticity?.assessment).toBe('genuine')
  })
  it('preserves forged and certified provenance while assessing a card',()=>{
    const s={...hire(start(),'appraiser'),cards:[{...card('forged',true,3),authenticity:{...card('forged',true,3).authenticity!,forged:true,certified:true}}]}
    const n=act(s,{type:'STAFF_APPRAISE',uid:'forged',id:'forged-check'})
    expect(n.cards[0].authenticity).toMatchObject({counterfeit:true,forged:true,certified:true})
  })
  it('only checks the current seller offer and updates its displayed item snapshots',()=>{
    const a=card('offer-a',true,1),b=card('offer-b',true,1),guest={...seller('a'),items:[{id:'a-item',offerId:'a',card:a,status:'pending' as const},{id:'b-item',offerId:'b',card:b,status:'pending' as const}],itemIndex:0}
    const s:GameState={...hire(start(),'appraiser'),business:{day:1,events:[],auction:{id:'a',title:'a',clue:'',cards:[],bidders:[],currentBid:1,increment:1,leader:'',round:0,status:'active',log:[]},offers:[a,b].map((c,i)=>({id:i?'b':'a',seller:'卖家',kind:'sell',card:c,asking:300,minimum:200,status:'open',attempts:0,expiresDay:1}))},reception:{day:1,queue:[],completed:[],active:guest}}
    expect(act(s,{type:'STAFF_APPRAISE',uid:'offer-b',id:'future'})).toBe(s)
    const n=act(s,{type:'STAFF_APPRAISE',uid:'offer-a',id:'current'})
    expect(n.business?.offers[0].card.authenticity?.assessment).toBe('counterfeit')
    expect(n.reception?.active?.items?.[0].card?.authenticity?.assessment).toBe('counterfeit')
    const resolved={...s,reception:{...s.reception!,active:{...guest,stage:'resolved' as const}}}
    expect(act(resolved,{type:'STAFF_APPRAISE',uid:'offer-a',id:'finished'})).toBe(resolved)
    const retail={...s,reception:{...s.reception!,active:undefined,retail:guest}}
    expect(act(retail,{type:'STAFF_APPRAISE',uid:'offer-a',id:'retail'}).staff?.uses.appraiser).toBe(1)
  })
})

describe('fictional card disguise',()=>{
  it('charges 200 for an owned ungraded counterfeit and retains its true origin and condition',()=>{
    const s={...hire(start(),'forger'),cards:[card('fake',true,1)]}
    const n=act(s,{type:'FORGE_CARD',uid:'fake',id:'forge'})
    expect(n.cards[0].authenticity).toMatchObject({counterfeit:true,quality:3,assessment:'unverified',forged:true})
    expect(n.cards[0].condition).toEqual(s.cards[0].condition)
    expect(n.cash).toBe(s.cash-200)
    expect(n.finance?.days.find(d=>d.day===1)?.expenses).toBe(3060)
    expect(n.staff?.uses.forger).toBe(1)
    expect(act({...n,processed:[]},{type:'FORGE_CARD',uid:'fake',id:'repeat'}).cash).toBe(n.cash)
  })
  it('rejects genuine, graded, certified, unaffordable and unavailable cards without spending uses',()=>{
    const s={...hire(start(),'forger'),cards:[card('real'),{...card('graded',true),grade:8},{...card('certified',true),authenticity:{...card('certified',true).authenticity!,certified:true}}]}
    for(const uid of ['real','graded','certified','missing'])expect(act(s,{type:'FORGE_CARD',uid,id:uid})).toBe(s)
    const poor={...s,cash:199,cards:[card('poor',true)]}
    expect(act(poor,{type:'FORGE_CARD',uid:'poor',id:'poor'})).toBe(poor)
  })
  it('limits disguise to two cards per day even after firing and rehiring',()=>{
    let s={...hire(start(),'forger'),cards:[card('one',true),card('two',true),card('three',true)]}
    for(const uid of ['one','two'])s=act(s,{type:'FORGE_CARD',uid,id:uid})
    expect(act(s,{type:'FORGE_CARD',uid:'three',id:'third'})).toBe(s)
    const fired=act(s,{type:'FIRE_STAFF',role:'forger',id:'fire'}),rehired=act(fired,{type:'HIRE_STAFF',role:'forger',id:'rehire'})
    expect(act(rehired,{type:'FORGE_CARD',uid:'three',id:'bypass'})).toBe(rehired)
  })
})

describe('staff save validation',()=>{
  it('accepts current and prior day staff but rejects impossible identities, payment dates and quotas',()=>{
    expect(validStaff(staff(),1)).toBe(true)
    expect(validStaff(staff(),2)).toBe(true)
    const valid=staff()
    for(const bad of [null,{...valid,members:[...valid.members,...valid.members]},{...valid,day:2},{...valid,highPriceThreshold:0},{...valid,uses:{restorer:4}},{...valid,uses:{appraiser:7}},{...valid,uses:{forger:3}},{...valid,uses:{unknown:1}},{...valid,uses:{restorer:-1}},{...valid,members:[{...valid.members[0],paidDay:2}]},{...valid,members:[{...valid.members[0],role:'unknown'}]},{...valid,members:[{...valid.members[0],hiredDay:0}]}]){
      expect(validStaff(bad as StaffState,1)).toBe(false)
    }
  })
})

describe('owner craft at the workbench',()=>{
  const damaged = ():OwnedCard=>({...card('worn'),condition:{version:1,defects:[
    {id:'edge',kind:'edge',severity:2,face:'front',x:1,y:52,angle:90,size:3}
  ]}})
  const repair:GameAction={type:'RESTORE_CARD',operator:'owner',uid:'worn',roll:0,id:'manual-repair'}
  const forge:GameAction={type:'FORGE_CARD',operator:'owner',uid:'fake',id:'manual-forge'}

  it('uses independent daily quotas, charges the owner and persists progress into the following day',()=>{
    const fake=card('fake',true)
    fake.authenticity!.assessment='counterfeit'
    const state={...start(),cards:[damaged(),fake]}
    const restored=gameReducer(state,repair),worked=gameReducer(restored,forge)
    expect(restored.cash).toBeLessThan(state.cash)
    expect(worked.cash).toBe(restored.cash-200)
    expect(ownerOf(worked)).toMatchObject({repairXp:4,forgeryXp:4,stamina:100})
    expect(worked.cards[1].authenticity).toMatchObject({counterfeit:true,forged:true})
    expect(ownerCraftRemaining(worked,'repair')).toBe(0)
    expect(ownerCraftRemaining(worked,'forge')).toBe(0)
    expect(gameReducer(worked,{...repair,id:'repeated'})).toBe(worked)
    const saved=JSON.parse(JSON.stringify(worked)) as GameState
    expect(validateSave(saved)).toBe(true)
    expect(ownerCraftRemaining({...saved,day:2},'repair')).toBe(1)
    expect(ownerCraftRemaining({...saved,day:2},'forge')).toBe(1)
  })

  it('requires the profession level and keeps the employee and owner practice separate',()=>{
    const base={...start(),cards:[damaged(),card('fake',true)]}
    const beginner={...base,xp:2999}
    expect(gameReducer(beginner,repair)).toBe(beginner)
    expect(gameReducer(beginner,forge)).toBe(beginner)
    const hired=hire(base,'restorer')
    const byOwner=gameReducer(hired,repair)
    expect(activeStaff(byOwner,'restorer')?.skillXp??0).toBe(0)
    expect(repairRemaining(byOwner)).toBe(3)
    const byStaff=gameReducer(hired,{...repair,operator:'staff'})
    expect(activeStaff(byStaff,'restorer')?.skillXp).toBe(12)
    expect(ownerOf(byStaff).repairXp??0).toBe(0)
    expect(ownerCraftRemaining(byStaff,'repair')).toBe(1)
  })
})

describe('rarity-gated appraisals',()=>{
  it.each([['C',1],['U',1],['R',1],['RR',2],['AR',2],['SR',3],['SAR',4],['MUR',5]] as const)('sets the printed %s rarity at level %i',(rarity,required)=>{
    const piece={...card('rare',true),rarity},s={...start(),cards:[piece]}
    expect(appraisalOption(s,piece,'owner').requiredLevel).toBe(required)
    const xp=[0,24,64,120,200][required-1]
    if(required>1){
      const low={...s,owner:{...ownerOf(s),appraisalXp:xp-1}}
      expect(gameReducer(low,{type:'APPRAISE_CARD',uid:'rare',id:'low'})).toBe(low)
    }
    const exact={...s,owner:{...ownerOf(s),appraisalXp:xp}}
    const done=gameReducer(exact,{type:'APPRAISE_CARD',uid:'rare',id:'allowed'})
    expect(done.cards[0].authenticity?.assessment).toBe('counterfeit')
    expect(ownerOf(done)).toMatchObject({stamina:92,appraisalXp:xp+8})
  })
  it('charges only the selected inspector and derives employee stamina from saved daily inspections',()=>{
    const art={...card('art',true),rarity:'AR'},special={...card('special',true),rarity:'SAR'}
    const s={...hire(start(),'appraiser'),cards:[art,special]}
    expect(appraisalOption(s,art,'owner')).toMatchObject({available:false,reason:'需鉴定 Lv.2'})
    expect(appraisalOption(s,art,'staff')).toMatchObject({level:2,stamina:48,available:true})
    expect(gameReducer(s,{type:'STAFF_APPRAISE',uid:'special',id:'insufficient'})).toBe(s)
    const n=gameReducer(s,{type:'STAFF_APPRAISE',uid:'art',id:'spend'})
    expect(n.owner).toEqual(s.owner)
    expect(appraiserStamina(n)).toBe(40)
    expect(activeStaff(n,'appraiser')?.skillXp).toBe(12)
    expect(n.cards[0].authenticity?.assessment).toBe('counterfeit')
    const old={...n,staff:{...n.staff!,uses:{appraiser:6}}}
    expect(validateSave(old)).toBe(true)
    expect(appraiserStamina(old)).toBe(0)
    expect(appraiserStamina(prepareStaffDay({...old,day:2}))).toBe(48)
    expect(gameReducer(n,{type:'APPRAISE_CARD',uid:'art',id:'repeat'})).toBe(n)
  })
})
