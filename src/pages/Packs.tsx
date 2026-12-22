import { displaySetName, displayName } from '../lib/locale'
import {
  Box,
  Grid2X2,
  Layers3,
  LockKeyhole,
  ShoppingBag,
  Sparkles,
} from '../components/PixelIcons';
import { useMemo, useRef, useState } from "react";
import { useOnRoomLeave } from '../hooks/useWindow'
import { money, packProduct, packSize } from "../game/catalog";
import { CardImage } from "../components/CardImage";
import { cardImageUrl } from "../lib/card-image";
import { CardArtworkDetail } from '../components/CardArtworkDetail'
import { GamePage } from '../components/GameNotebook'
import type { Card } from '../game/types'
import Catalog from './Catalog'
import { PackArt } from "../components/PackArt";
import { PackRoute } from "../components/PackRoute";
import { PackPullRates, PullTierBadge } from "../components/PackPullRates";
import { LoadingState } from "../components/LoadingState";
import type { ViewProps } from "../ui-types";
import { canBuyPack, canOpenPack, curatedPack, curatedSet, CURATED_PACKS, packIndex, packProgressionOf, packUnlocked } from '../game/pack-catalog';
import { newId } from '../lib/crypto-random';
import { BOX_PACKS, BOX_SIZE } from '../game/random'
import { cardValue } from '../game/valuation';
import { boxesLeft, dailyBoxes, orderBoxes, supplyLevel, supplyOf } from '../game/supply'
import { SUGGESTED_CASH_RESERVE } from '../game/pack-support'
import { printKey } from '../game/collectors'
import '../styles/pages/pack-browser.css'

type PackView = 'preview' | 'catalog' | 'rates'

function focusPackPane(pane: HTMLDivElement | null) {
  pane?.focus({preventScroll:true})
}

export default function Packs(
  p: ViewProps & { open: (count: number) => void },
) {
  const [list, setList] = useState<PackView | null>(null)
  const [artwork, setArtwork] = useState<Card | null>(null)
  const [drafts, setDrafts] = useState<Record<string,string>>({})
  const listOpener = useRef<HTMLButtonElement | null>(null)
  const cardOpener = useRef<HTMLElement | null>(null)
  const openList = (view: PackView, opener: HTMLButtonElement) => {
    listOpener.current = opener
    setList(view)
  }
  const viewCard = (card: Card) => {
    cardOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setArtwork(card)
  }
  const back = () => {
    if (!list) return p.navigate('shop')
    const opener = artwork ? cardOpener.current : listOpener.current
    if (artwork) setArtwork(null)
    else setList(null)
    requestAnimationFrame(() => opener?.focus({preventScroll: true}))
  }
  useOnRoomLeave(() => { setArtwork(null); setList(null) })
  const data = p.data;
  const preview = useMemo(() => {
    if (list !== 'preview' || !data) return []
    const numbers = new Set<string>()
    return data.cards
      .filter(card => {
        if (!card.image || !card.id || numbers.has(card.localId)) return false
        numbers.add(card.localId)
        return true
      })
      .map(card => ({ card, value: cardValue(card) }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6)
  }, [data, list])
  const selected = curatedPack(p.setId);
  // The bench and its controls belong to the selected pack, not to its async card pool.
  const seriesInfo = data?.set ?? (selected ? curatedSet(selected,p.language) : p.sets.find(s=>s.id===p.setId))
  const product = seriesInfo ? packProduct(seriesInfo) : undefined;
  const stock = product ? (p.state.stock[product.id]?.quantity ?? 0) : 0;
  const progress = packProgressionOf(p.state);
  const supply=supplyOf(p.state),remaining=boxesLeft(p.state)
  const trading=supply.introduced&&p.state.businessClosedDay!==p.state.day&&
    (p.state.businessOpenedDay===undefined||p.state.businessOpenedDay===p.state.day)
  const unlocked = packUnlocked(p.state, p.setId);
  const next = packIndex(p.setId) === progress.unlocked;
  const buyable = !!product && canBuyPack(p.state, product);
  const series = product?.setId ?? p.setId
  const draft = drafts[series] ?? '1'
  const boxes = Number(draft)
  const updateDraft = (value:string) => setDrafts(current=>({...current,[series]:value}))
  const due = supply.orders.reduce((total,order)=>order.setId===series ? total+order.boxes : total,0)
  const unit = (product?.cost ?? 0)*BOX_PACKS
  const max = unit ? Math.min(remaining,Math.floor(p.state.cash/unit)) : 0
  const quote = buyable && data ? orderBoxes(p.state,series,boxes) : undefined
  const after = p.state.cash-(quote?.order.total ?? 0)
  const submitOrder = () => {
    if (!quote) return
    if (p.act({type:'ORDER_BOXES',setId:series,boxes,id:newId()},'预订成功，明早到货。')) updateDraft('1')
  }
  const openable = !!product && canOpenPack(p.state, product)&&(unlocked||stock>0);
  const legacy = Object.values(p.state.stock).filter(s => s.kind === 'pack' && s.language === 'ja' && s.quantity > 0 && !curatedPack(s.setId) && canOpenPack(p.state, s));
  const playable = !!data?.cards.length && !p.loading;
  const loosePacks = stock > 0 && stock < BOX_PACKS
  const size = loosePacks ? packSize(p.setId) : BOX_SIZE
  const listTitle = list === 'preview' ? '系列卡牌预览' : list === 'rates' ? '稀有度爆率' : '完整卡池'
  const seen = new Set(p.state.discoveries)
  const collected = data?.cards.filter(card => seen.has(printKey(card))).length ?? 0
  return (
    <GamePage scene="packs" state={p.state} title={artwork ? '卡牌原图' : list ? listTitle : '开包时刻'} back={back} hasSubpage={!!list}>
    <div className="page-enter packs-page opening-bench" hidden={!!list}>
      <div className="pack-series-rail">
      <PackRoute p={p} />
      {legacy.length ? <label className="pack-legacy-stock"><span className="sr-only">选择旧库存卡包</span><select value={legacy.some(s => s.setId === p.setId) ? `pack:ja:${p.setId}` : ''} onChange={e => { const pack = p.state.stock[e.target.value]; if (pack?.setId && pack.language === 'ja') p.selectSet(pack.setId) }}><option value="" disabled>旧库存卡包</option>{legacy.map(s => <option key={s.id} value={s.id}>{displaySetName(s.name)} · {s.quantity} 包</option>)}</select></label> : null}
      </div>
      {!seriesInfo ? (
        <LoadingState error={p.error} loading={p.loading} retry={p.retry} />
      ) : (
        <div className="studio-grid">
          <section className="opening-studio panel">
            <div className="mat-heading"><Sparkles size={14}/>{selected?.theme ?? seriesInfo.id}</div>
            <div className="opening-stage">
              {data && <img
                className="stage-card stage-left"
                src={cardImageUrl(
                  data.cards.find((c) => c.localId === "223")?.image ??
                    data.cards[0]?.image,
                )}
                alt="系列卡图预览"
              />}
              <PackArt
                image={seriesInfo.image}
                setId={seriesInfo.id}
                name={selected?.name ?? displaySetName(seriesInfo.name)}
              />
              {data && <img
                className="stage-card stage-right"
                src={cardImageUrl(
                  data.cards.find((c) => c.localId === "217")?.image ??
                    data.cards.at(-1)?.image,
                )}
                alt="系列卡图预览"
              />}
            </div>
            <button type="button" className="mat-catalog" aria-label={p.error?'重新载入':'查看完整卡池'}
              aria-busy={p.loading} title={p.error || undefined} disabled={!playable&&!p.error}
              onClick={e => p.error ? p.retry() : openList('catalog', e.currentTarget)}>
              <Grid2X2 size={15}/>{p.error?'卡池加载失败 · 重新载入':<>
                完整卡池
                <progress aria-label="图鉴收录进度" value={data?collected:undefined} max={data?.cards.length||1}/>
                <span>{data?`已收录 ${collected} / ${data.cards.length}`:'载入中…'}</span>
              </>}
            </button>
          </section>
          <section className="pack-controls panel">
            <span className="pack-spec">{seriesInfo.id} · {BOX_PACKS} 包 / 盒 · {size} 张 / 包</span>
            <h2>{selected?.name ?? displaySetName(seriesInfo.name)}</h2>
            <div className="pack-stock">
              <Box size={19} />
              <div>
                <span>库存</span>
                <strong>
                  {stock}
                  <small> 包</small>
                </strong>
              </div>
              {due>0&&<b className="pack-incoming">明早到货 {due} 盒</b>}
            </div>
            {openable && <>
            <button
              className="button primary open-button"
              disabled={!playable || stock < BOX_PACKS}
              onClick={() => p.open(BOX_PACKS)}
            >
              <Sparkles size={18} />
              打开一盒
            </button>
            {stock < BOX_PACKS && <div className="pack-shortage">
              <span>还差 {BOX_PACKS - stock} 包凑齐一盒</span>
              {loosePacks && <button type="button" className="text-button" disabled={!playable} onClick={() => p.open(1)}>单开一包</button>}
            </div>}
            </>}
            {!supply.introduced ? <p className="box-configuration">接待结束后，找林经理开通订货</p> :
              buyable && <section className="pack-order" aria-label="电话订货">
                <h3><ShoppingBag size={16}/>电话订货 <span>{money(unit)} / 盒</span></h3>
                <p>供货 Lv.{supplyLevel(p.state)} · 今日共用额度剩 {remaining} / {dailyBoxes(p.state)} 盒</p>
                {!trading ? <p>{p.state.businessClosedDay===p.state.day?'今日已打烊，明早可订货':'开始营业后可订货'}</p> : !remaining ? <p>今日额度已用完</p> : <>
                  <div className="pack-order-controls">
                    <div className="pack-quantity">
                      <button type="button" aria-label="减少数量" disabled={!max||boxes<=1} onClick={()=>updateDraft(String(Math.max(1,Math.min(max,Math.floor(boxes)-1))))}>−</button>
                      <input type="number" aria-label="预订盒数" min={1} max={Math.max(1,max)} disabled={!max} value={draft} onChange={e=>updateDraft(e.target.value)}/>
                      <button type="button" aria-label="增加数量" disabled={boxes>=max||!max} onClick={()=>updateDraft(String(Math.max(1,Math.floor(boxes)+1)))}>+</button>
                    </div>
                    <button className="button primary" disabled={!quote} onClick={submitOrder}>确认预订{quote?' '+money(quote.order.total):''}</button>
                  </div>
                  <p role="status" data-warning={!p.loading&&(!quote||after<SUGGESTED_CASH_RESERVE)}>
                    {!data ? p.error?'请重新载入卡池':'正在整理卡池…' : quote ? `明早送达 · 付款后 ${money(after)}${after<SUGGESTED_CASH_RESERVE?' · 周转金偏低':''}` :
                      !max ? '现金不足' : `请填写 1 至 ${max} 之间的整盒数量`}
                  </p>
                </>}
              </section>}
            {supply.introduced&&selected && !unlocked && <div className="pack-license">
              <span>{openable&&stock>0?'现货可开 · ':''}{!next ? `前置系列 · ${CURATED_PACKS[packIndex(selected.id) - 1]?.name}` : p.state.cash < selected.unlockCost ? `资金缺口 ${money(selected.unlockCost - p.state.cash)}` : '开放本系列订货 · 每日额度 +5 盒'}</span>
              <button className="button primary" disabled={!data || !next || !trading || p.state.cash < selected.unlockCost} onClick={() => p.act({ type: 'UNLOCK_PACK', setId: selected.id, id: newId() }, `${selected.name} 已开放订货`)}>
                <LockKeyhole size={15}/>开放下一系列 · {money(selected.unlockCost)}
              </button>
            </div>}
            {!selected && !openable && <p className="coverage-warning">仅供图鉴查阅</p>}
            {data?.partial ? (
              <p className="coverage-warning">
                卡池未完整 · {data.cards.length} 张可抽取
              </p>
            ) : null}
            <div className="pack-desk-tools">
              <button type="button" aria-label="系列卡牌预览" disabled={!playable} onClick={e => openList('preview', e.currentTarget)}><Sparkles size={15}/>卡牌预览</button>
              <button type="button" disabled={!playable} onClick={e=>openList('rates',e.currentTarget)}><Layers3 size={15}/>稀有度爆率</button>
            </div>
          </section>
        </div>
      )}
    </div>
    {list && data && <div className="pack-browser">
      <header className="pack-browser-nav"><strong>{selected?.name ?? displaySetName(data.set.name)} · {data.set.id}</strong></header>
      <div className="pack-browser-list" hidden={!!artwork} role="region" aria-label={listTitle} tabIndex={-1} ref={focusPackPane}>
        {list === 'rates' ? <div className="pack-rates-sheet">
          <div className="pull-rates-set"><strong>日文 · 每包 {size} 张</strong></div>
          <PackPullRates cards={data.cards} size={size} />
          {!loosePacks&&<p className="pull-rates-pool-note">每盒保底 3 张 AR 以上，另有 1 张 SR 以上。宝藏包另计。</p>}
          {data.warning || data.partial ? <p className="pull-rates-pool-note">{data.warning || '本系列部分卡牌缺图，仅从已提供卡图的卡池抽取。'}</p> : null}
        </div> : list === 'catalog' ? <Catalog {...p} detail={viewCard}/> : (
        <section className="featured-cards">
          <div className="preview-card-row">
            {preview.map(({ card: c, value }) => (
                <button key={c.id} onClick={() => viewCard(c)}>
                  <CardImage src={c.image} name={displayName(c.name, c.language)} />
                  <span title={displayName(c.name, c.language)}>{displayName(c.name, c.language)}</span>
                  <div className="preview-card-meta">
                    <small>#{c.localId}</small>
                    <PullTierBadge card={c} />
                  </div>
                  <div className="preview-card-price" aria-label="未评级定价">
                    <strong>{money(value)}</strong>
                  </div>
                </button>
              ))}
          </div>
        </section>
        )}
      </div>
      {artwork && <div className="pack-browser-detail" role="region" aria-label="卡牌原图" tabIndex={-1} ref={focusPackPane}><CardArtworkDetail card={artwork}/></div>}
    </div>}
    </GamePage>
  );
}
