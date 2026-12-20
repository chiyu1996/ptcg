import type { CSSProperties } from 'react'
import { BookOpen, Check, Clock3, Coins, Eye, X } from './PixelIcons'
import { Modal } from './Modal'
import { TrainerSpriteImage } from './TrainerSpriteImage'
import { trainerSpriteFor } from '../game/trainer-roster'
import { customerName } from '../game/reception'
import { collectorLikes, negotiationLimit, psychologyOf } from '../game/customer-psychology'
import { ownerOf, skillLevel } from '../game/owner'
import type { CounterCustomer, GameState } from '../game/types'
import '../styles/components/customer-profile.css'

function TraitGauge({ value, kind }: { value: number; kind: 'ability' | 'greed' }) {
  const Icon = kind === 'ability' ? Eye : Coins
  return <div className={'profile-gauge profile-gauge-' + kind} role="img" aria-label={`${kind === 'ability' ? '能力' : '贪婪'} ${value} / 5`}>
    <svg viewBox="0 0 120 106" aria-hidden="true" shapeRendering="crispEdges">
      {Array.from({ length: 10 }, (_, i) => {
        const angle = (-216 + i * 28) * Math.PI / 180
        return <rect key={i} x={Math.round(56 + Math.cos(angle) * 44)} y={Math.round(51 + Math.sin(angle) * 44)} width="9" height="9" fill={i < value * 2 ? 'var(--trait-accent)' : '#d5c3a0'}/>
      })}
      <path d="M15 94h10v3H15M94 90h3v4h4v3h-4v4h-3v-4h-4v-3h4" fill="#9b896c"/>
    </svg>
    <Icon size={39}/><span>{value}<small> / 5</small></span>
  </div>
}

export function CustomerProfile({ state, guest: snapshot, onClose, returnFocusTo }: { state: GameState; guest: CounterCustomer; onClose: () => void; returnFocusTo?: HTMLElement | null }) {
  const r = state.reception
  const guest = [r?.active, r?.retail, ...(r?.completed ?? []), ...(r?.retailCompleted ?? [])].find(g => g?.id === snapshot.id) ?? snapshot
  const traits = psychologyOf(guest), sprite = trainerSpriteFor(guest.id, guest.trainerSprite)
  const card = guest.kind === 'buy' ? state.listings.find(l => l.id === guest.listingId)?.card : undefined
  const likesCurrent = collectorLikes(guest, card)
  const limit = negotiationLimit(guest, skillLevel(ownerOf(state).conversationXp))
  const ability = ['初学者', '略懂一二', '经验丰富', '眼光老练', '辨假行家'][guest.insight - 1]
  const greed = ['大方爽快', '比较随和', '精打细算', '相当计较', '寸利必争'][traits.greed - 1]
  const role = guest.kind === 'buy' ? '买家' : guest.kind === 'sell' ? '卖家' : '寄售委托人'
  const style = { '--profile-sprite-width': 'bounds' in sprite?sprite.bounds[2]:80, '--profile-sprite-height': 'bounds' in sprite?sprite.bounds[3]:80 } as CSSProperties
  return <Modal title="来客档案" wide onClose={onClose} returnFocusTo={returnFocusTo}>
    <div className="customer-profile" data-guest-id={guest.id}>
      <div className="profile-stage" style={style}>
        <span className="profile-visitor-tag">{role}</span>
        <div className="profile-stage-window" aria-hidden="true"><i/><i/></div>
        <div className="profile-trainer"><TrainerSpriteImage visitorId={guest.id} spriteId={guest.trainerSprite} framing="avatar"/></div>
        <div className="profile-stage-floor" aria-hidden="true"/>
        <div className="profile-stage-caption"><strong>{customerName(state, guest)}</strong></div>
      </div>
      <section className="profile-notes" aria-label="顾客心理特征">
        <div className="profile-traits">
          <section className="profile-trait"><TraitGauge value={guest.insight} kind="ability"/><div><h4>辨假能力 · 品鉴 Lv.{guest.taste??guest.insight}</h4><p>{ability}</p></div></section>
          <section className="profile-trait"><TraitGauge value={traits.greed} kind="greed"/><div><h4>议价性格</h4><p>{greed}</p></div></section>
          <section className={'profile-trait profile-stamp ' + (traits.impatient ? 'is-impatient' : '')}>
            <div className="profile-trait-seal"><Clock3 size={58}/>{traits.impatient ? <Check size={27}/> : <X size={25}/>}</div>
            <div><h4>耐心 <small>{traits.impatient ? '急性子' : '沉得住气'}</small></h4><p className="profile-patience">{guest.stage === 'resolved' ? '交易已结束' : guest.finalOffer ? '已出最终价' : `剩余议价 ${Math.max(0, limit - guest.attempts)} 次`}</p></div>
          </section>
          <section className={'profile-trait profile-stamp ' + (traits.favorite ? 'is-collector' : '')}>
            <div className="profile-trait-seal"><BookOpen size={58}/>{traits.favorite ? <Check size={27}/> : <X size={25}/>}</div>
            <div><h4>{traits.favorite ? '收藏家' : '收藏偏好'}</h4><p className="profile-favorite" data-liked-current={likesCurrent}>{traits.favorite ? `${traits.favorite}${likesCurrent ? ' · 愿意溢价' : ''}` : '无特定偏好'}</p></div>
          </section>
        </div>
      </section>
    </div>
  </Modal>
}
