import { useMemo, useRef, useState } from 'react'
import { CardPicker } from '../components/CardAlbum'
import { Clock3, Plus, X, LockKeyhole, ReceiptText, Sparkles, Wrench } from '../components/PixelIcons'
import { ConditionCard } from '../components/ConditionCard'
import { TrainerSpriteImage } from '../components/TrainerSpriteImage'
import { useOnRoomLeave, useWindowBack } from '../hooks/useWindow'
import { AGENCIES } from '../game/business'
import { money } from '../game/catalog'
import {
  COMMISSION_RATES, FAKE_SLAB_GRADE, commissionCapacity, commissionDays, commissionFee, commissionProblem,
  commissionQuote, commissionRemaining, commissionTargetPrice,
} from '../game/commissions'
import { featureUnlocked } from '../game/unlocks'
import type { AgencyId, CommissionKind, CommissionTier, GameState, OwnedCard } from '../game/types'
import { newId } from '../lib/crypto-random'
import { displayName } from '../lib/locale'
import type { ViewProps } from '../ui-types'
import { FeatureGuide } from '../components/FeatureGuide'
import '../styles/pages/workshop.css'

const services = {
  repair: '仅修复', crack: '仅拆壳', crackRepair: '拆壳并修复', disguise: '假卡伪装', fakeSlab: '虚假评级卡砖',
} satisfies Record<CommissionKind,string>
const repair: CommissionKind[] = ['repair','crack','crackRepair']
const forge: CommissionKind[] = ['disguise','fakeSlab']
const tiers: CommissionTier[] = ['normal','pro','master']
const dayLabel = (days:number) => days ? days + ' 天' : '立即'
const cardLabel = (card:OwnedCard) => displayName(card.name,card.language) + ' · ' + card.setId + ' #' + card.localId

function terms(kind:CommissionKind,tier:CommissionTier) {
  const r = COMMISSION_RATES[tier]
  const price = (base:number,percent:number) => money(base) + (percent ? ' ＋ ' + percent + '%' : '')
  const crack = '拆壳损伤 ' + r.crackDamage + '%'
  const improvement = '改善 ' + r.improve + '% · 不变 ' + r.unchanged + '% · 损伤 ' + r.damage + '%'
  if (kind === 'crack') return {fee:money(r.crackFee),risk:crack}
  if (kind === 'repair' || kind === 'crackRepair') return {
    fee:price(r.repairBase + (kind === 'repair' ? 0 : r.crackFee),r.repairPercent),
    risk:(kind === 'repair' ? '' : crack + '，再修复 · ') + improvement + ' · 痕迹识别率 ×' + r.repairDetection,
  }
  return {fee:price(r.forgeBase,r.forgePercent),risk:'顾客识破概率 ×' + r.forgeDetection}
}

function TermsNote({kind}:{kind:CommissionKind}) {
  return <div className="workshop-note">
    {kind==='crack' || kind==='crackRepair' ? <p>拆壳取消原评级和溢价，注销本卡原有效证书。再次送评会获得新编号。</p> : null}
    {kind==='repair' || kind==='crackRepair' ? <p>按正常裸卡基础价计费，已含材料。每张最多修复 3 次，一次只改善一处瑕疵，不保证升分。每次都留痕，遭拒评不退评级费。</p> : null}
    {forge.includes(kind) ? <p>{kind==='disguise'?'伪装会清除卡面和卡背的明显印刷破绽，但仍可能被顾客或评级机构识破。':'固定制作 10 分虚假评级卡砖，证书编号不会登记。'} 不会获得有效证书。顾客识破扣 18 声望，蒙混成交扣 5 声望。</p> : null}
  </div>
}

function Records({state}:{state:GameState}) {
  const {jobs=[],history=[]} = state.commissions ?? {}
  const [limit,setLimit] = useState(30)
  const rows = [...jobs].sort((a,b)=>a.dueDay-b.dueDay)
  const past = [...history].sort((a,b)=>b.dueDay-a.dueDay)
  return <div className="workshop-book">
    {([['在途',rows],['已返还',past]] as const).map(([title,items])=><section key={title}>
      <h3>{title} · {items.length} 张</h3>
      {!items.length && <p>暂无{title}记录</p>}
      {items.slice(0,title==='在途'?items.length:limit).map(item=><div className="workshop-entry" key={item.id+'-'+item.uid}>
        <strong>{displayName(item.name)}</strong>
        <span>{COMMISSION_RATES[item.tier].label} · {services[item.kind]}</span>
        <span>第 {item.day} 天送出 · 第 {item.dueDay} 天返还</span>
        <b>{money(item.fee)}</b>
        <span>{title==='在途'?'还需 '+(item.dueDay-state.day)+' 天':item.result}</span>
      </div>)}
    </section>)}
    {past.length>limit&&<button className="button secondary" onClick={()=>setLimit(limit+30)}>查看更多记录</button>}
  </div>
}

function CommissionDesk({p,kind}:{p:ViewProps;kind:CommissionKind}) {
  const {state} = p
  const [tier,setTier] = useState<CommissionTier>('normal')
  const [uids,setUids] = useState<string[]>([])
  const [agency,setAgency] = useState<AgencyId>('PSA')
  const [picking,setPicking] = useState(false)
  const [confirm,setConfirm] = useState(false)
  const [error,setError] = useState('')
  const review = useRef<HTMLButtonElement>(null)
  const pick = useRef<HTMLButtonElement>(null)
  const cancel = () => {
    setConfirm(false)
    setError('')
    requestAnimationFrame(()=>review.current?.focus({preventScroll:true}))
  }
  useWindowBack(confirm ? cancel : undefined)
  useOnRoomLeave(()=>{setPicking(false);setConfirm(false);setError('')})
  const request = {kind,tier,uids,...(kind==='fakeSlab'?{agency,grade:FAKE_SLAB_GRADE}:{})}
  const quote = commissionQuote(state,request)
  const remaining = commissionRemaining(state,kind,tier)
  const days = commissionDays(kind,tier)
  const due = days ? '第 '+quote.dueDay+' 天返还' : '立即返还'
  const selected = new Set(uids)
  const risk = terms(kind,tier).risk
  const label = COMMISSION_RATES[tier].label + (forge.includes(kind)?'制假师':'修复师')
  const inTransit = state.commissions?.jobs.filter(job=>forge.includes(job.kind)===forge.includes(kind)).length??0
  const available = useMemo(()=>state.cards.filter(card=>!commissionProblem(state,card,kind)),[state,kind])
  const emptyMessage = kind==='repair'?'暂无可修复的未评级瑕疵卡':kind==='disguise'?'暂无可伪装的已识别假卡':kind==='fakeSlab'?'暂无可制作虚假评级卡砖的卡牌':'暂无符合条件的评级卡'
  const quota = kind==='crackRepair' ? '今日剩余拆壳 '+commissionRemaining(state,'crack',tier)+' 张 · 修复 '+commissionRemaining(state,'repair',tier)+' 张' : '今日剩余 '+remaining+' / '+commissionCapacity(kind,tier)+' 张'
  const toggle = (uid:string) => {
    setError('')
    setUids(list=>list.includes(uid)?list.filter(id=>id!==uid):[...list,uid])
  }
  function submit() {
    if (quote.reason || !uids.length) return
    const message = days ? '已委托 '+uids.length+' 张卡，'+due+'。' : '已拆壳，结果可在委托记录中查看。'
    if (!p.act({type:'COMMISSION',...request,total:quote.total,id:newId()},message)) {
      setError('未能提交，请返回核对库存、额度和余额。')
      return
    }
    setConfirm(false)
    setUids([])
    setError('')
    requestAnimationFrame(()=>pick.current?.focus({preventScroll:true}))
  }
  return <>
    <div className="workshop-desk" onClickCapture={()=>setConfirm(false)} onChangeCapture={()=>setConfirm(false)}>
      <section className="workshop-makers" aria-label="选择师傅">
        <h3>选择师傅 <small>在途共 {inTransit} 张</small></h3>
        {tiers.map(rank=>{
          const info=terms(kind,rank)
          return <button key={rank} aria-pressed={tier===rank} onClick={()=>{setTier(rank);setError('')}}>
            <TrainerSpriteImage visitorId={'workshop-'+(forge.includes(kind)?'forge':'repair')+'-'+rank}/>
            <span><strong>{COMMISSION_RATES[rank].label}</strong><b>{info.fee}</b></span>
            <span>今日余 {commissionRemaining(state,kind,rank)} / {commissionCapacity(kind,rank)} 张 <em><Clock3 size={12}/>{dayLabel(commissionDays(kind,rank))}</em></span>
            <small>{info.risk}</small>
          </button>
        })}
        <TermsNote kind={kind}/>
      </section>
      <section className="workshop-stock" aria-label="委托单">
        <div className="workshop-filters">
          <h3>委托单 · {services[kind]}</h3>
          {kind==='fakeSlab'&&<>
            <label>展示机构<select value={agency} onChange={e=>setAgency(e.target.value as AgencyId)}>{AGENCIES.map(a=><option key={a.id}>{a.id}</option>)}</select></label>
            <span className="workshop-fixed-grade" aria-label="固定展示分数">展示分数 <b>{FAKE_SLAB_GRADE} 分</b></span>
          </>}
        </div>
        <div className="workshop-list">
          {quote.rows.map(({card,fee})=><article key={card.uid} data-card-uid={card.uid}>
            <button className="workshop-preview" aria-label={'鉴赏 '+cardLabel(card)} onClick={()=>p.detail(card)}><ConditionCard card={card}/></button>
            <div>
              <strong>{displayName(card.name,card.language)}</strong>
              <small>{card.setId} #{card.localId} · {card.fakeSlab?card.fakeSlab.agency+' '+card.fakeSlab.grade+' 分':card.grade?(card.gradingAgency??'CCIC')+' '+card.grade+' 分':'已修 '+(card.restoration?.length??0)+'/3'}</small>
              <b>{money(fee)}</b>
            </div>
            <button className="workshop-remove" aria-label={'撤回 '+cardLabel(card)} onClick={()=>toggle(card.uid)}><X size={14}/></button>
          </article>)}
          <button className="workshop-pick" ref={pick} aria-label="从收藏册选卡" onClick={()=>setPicking(true)}>
            <span><img src="/images/shop-tools/album.svg" alt=""/><Plus size={16}/></span>
            <strong>{uids.length?'继续选卡':'从收藏册选卡'}</strong>
            <small>{available.length?'可委托 '+available.length+' 张':emptyMessage}</small>
          </button>
        </div>
      </section>
    </div>
    {confirm ? <footer key="confirm" className="workshop-total workshop-confirm" aria-label="确认委托">
      <div>
        <strong>{label} · {services[kind]}{kind==='fakeSlab'?' · '+agency+' '+FAKE_SLAB_GRADE+' 分':''} · {uids.length} 张 · {due}</strong>
        <small>{risk} · 付款后余额 {money(state.cash-quote.total)}</small>
      </div>
      {(error||quote.reason)&&<span role="alert">{error||quote.reason}</span>}
      <button className="button secondary" autoFocus onClick={cancel}>修改委托</button>
      <button className="button primary" disabled={!!quote.reason||!uids.length} onClick={submit}>支付 {money(quote.total)} 并委托</button>
    </footer> : <footer key="summary" className="workshop-total">
      <div><strong>已选 {uids.length} 张 · 合计 {money(quote.total)}</strong><small>{quota} · {due}</small></div>
      {uids.length>0&&<button className="text-button" onClick={()=>setUids([])}>清空选择</button>}
      {uids.length>0&&quote.reason&&<span role="alert">{quote.reason}</span>}
      <button className="button primary" ref={review} disabled={!uids.length||!!quote.reason} onClick={()=>{setError('');setConfirm(true)}}>核对委托</button>
    </footer>}
    {picking&&<CardPicker title={'委托选卡 · '+services[kind]} state={state} source={available} detail={p.detail}
      actionLabel="提交" selected={selected} onPick={card=>toggle(card.uid)} onDone={()=>setPicking(false)}
      emptyMessage={emptyMessage} summary={<> · 委托费 {money(quote.total)}{uids.length>0&&quote.reason&&<span role="alert"> · {quote.reason}</span>}</>}
      price={card=><strong title="委托费用">{money(commissionFee(commissionTargetPrice(card,kind,agency,FAKE_SLAB_GRADE),kind,tier))}</strong>}/>}
  </>
}

export default function Operations(p:ViewProps) {
  const [tab,setTab] = useState<'repair'|'forge'|'records'>('repair')
  const [kind,setKind] = useState<CommissionKind>('repair')
  const repairGuide=useRef<HTMLButtonElement>(null),forgeGuide=useRef<HTMLButtonElement>(null)
  const unlocked = featureUnlocked(p.state,'forger')
  const guide=p.state.pendingUnlockGuides?.find(id=>id==='restoration'||id==='forger')
  return <div className="page-enter workshop-page">
    <nav className="workshop-nav" aria-label="后台工作室">
      <button ref={repairGuide} aria-pressed={tab==='repair'} onClick={()=>{setTab('repair');setKind('repair')}}><Wrench size={17}/>修复师</button>
      <button ref={forgeGuide} aria-pressed={tab==='forge'} disabled={!unlocked} onClick={()=>{setTab('forge');setKind('disguise')}}>{unlocked?<Sparkles size={17}/>:<LockKeyhole size={17}/>}制假师{!unlocked&&' Lv.5'}</button>
      <button aria-pressed={tab==='records'} onClick={()=>setTab('records')}><ReceiptText size={17}/>委托记录</button>
    </nav>
    {guide&&<FeatureGuide key={guide} state={p.state} guide={guide} targetRef={guide==='forger'?forgeGuide:repairGuide} act={p.act}/>}
    {tab==='records'?<Records state={p.state}/>:<>
      <nav className="workshop-kind" aria-label="委托业务">{(tab==='repair'?repair:forge).map(k=><button key={k} aria-pressed={kind===k} onClick={()=>setKind(k)}>{services[k]}</button>)}</nav>
      <CommissionDesk key={kind} p={p} kind={kind}/>
    </>}
  </div>
}
