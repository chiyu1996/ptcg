import { displaySetName, displayName } from '../lib/locale'
import {
  Box,
  Grid2X2,
  Layers3,
  LockKeyhole,
  ShoppingBag,
  Sparkles,
} from '../components/PixelIcons';
import { useRef, useState } from "react";
import { money, packProduct, packSize } from "../game/catalog";
import { CardImage, cardImageUrl } from "../components/CardImage";
import Catalog from './Catalog'
import { PackArt } from "../components/PackArt";
import { PackRoute } from "../components/PackRoute";
import { PackPullRates, PullTierBadge } from "../components/PackPullRates";
import { LoadingState } from "../components/LoadingState";
import { Modal } from "../components/Modal";
import type { ViewProps } from "../ui-types";
import { canBuyPack, canOpenPack, curatedPack, CURATED_PACKS, packIndex, packProgressionOf, packUnlocked } from '../game/pack-catalog';
import { newId } from '../hooks/useGame';
import { BOX_PACKS, BOX_SIZE } from '../game/random'
import { cardValue } from '../game/valuation';
import { boxesLeft, supplyOf } from '../game/supply'

export default function Packs(
  p: ViewProps & { open: (count: number) => void },
) {
  const [catalogOpen,setCatalogOpen]=useState(false)
  const [ratesOpen, setRatesOpen] = useState(false);
  const [previewsOpen, setPreviewsOpen] = useState(false);
  const ratesButton = useRef<HTMLButtonElement>(null);
  const closeRates = () => {
    setRatesOpen(false);
    requestAnimationFrame(() => ratesButton.current?.focus({ preventScroll: true }));
  };
  const data = p.data;
  const product = data ? packProduct(data.set) : undefined;
  const stock = product ? (p.state.stock[product.id]?.quantity ?? 0) : 0;
  const selected = curatedPack(p.setId);
  const progress = packProgressionOf(p.state);
  const supply=supplyOf(p.state),remaining=boxesLeft(p.state)
  const trading=supply.introduced&&p.state.businessClosedDay!==p.state.day
  const unlocked = packUnlocked(p.state, p.setId);
  const next = packIndex(p.setId) === progress.unlocked;
  const buyable = !!product && canBuyPack(p.state, product);
  const openable = !!product && canOpenPack(p.state, product)&&(unlocked||stock>0);
  const legacy = Object.values(p.state.stock).filter(s => s.kind === 'pack' && s.language === 'ja' && s.quantity > 0 && !curatedPack(s.setId) && canOpenPack(p.state, s));
  const playable = !!data?.cards.length && !p.loading;
  const quantity=stock>0&&stock<BOX_PACKS?1:BOX_PACKS
  const size=quantity===BOX_PACKS?BOX_SIZE:packSize(p.setId)
  return (
    <div className="page-enter packs-page opening-bench">
      <div className="pack-series-rail">
      <PackRoute p={p} />
      {legacy.length ? <label className="pack-legacy-stock"><span className="sr-only">选择旧库存卡包</span><select value={legacy.some(s => s.setId === p.setId) ? `pack:ja:${p.setId}` : ''} onChange={e => { const pack = p.state.stock[e.target.value]; if (pack?.setId && pack.language === 'ja') p.selectSet(pack.setId) }}><option value="" disabled>旧库存卡包</option>{legacy.map(s => <option key={s.id} value={s.id}>{displaySetName(s.name)} · {s.quantity} 包</option>)}</select></label> : null}
      </div>
      {p.loading || p.error || !data ? (
        <LoadingState error={p.error} loading={p.loading} retry={p.retry} />
      ) : (
        <div className="studio-grid">
          <section className="opening-studio panel">
            <div className="opening-stage">
              <img
                className="stage-card stage-left"
                src={cardImageUrl(
                  data.cards.find((c) => c.localId === "223")?.image ??
                    data.cards[0]?.image,
                )}
                alt="系列卡图预览"
              />
              <PackArt
                key={`${p.language}:${p.setId}`}
                image={data.set.image}
                setId={data.set.id}
                name={selected?.name ?? displaySetName(data.set.name)}
              />
              <img
                className="stage-card stage-right"
                src={cardImageUrl(
                  data.cards.find((c) => c.localId === "217")?.image ??
                    data.cards.at(-1)?.image,
                )}
                alt="系列卡图预览"
              />
            </div>
          </section>
          <section className="pack-controls panel">
            <span className="pack-spec">{data.set.id} · {size} 张 / 包</span>
            <h2>{selected?.name ?? displaySetName(data.set.name)}</h2>
            <div className="pack-stock">
              <Box size={19} />
              <div>
                <span>库存</span>
                <strong>
                  {stock}
                  <small> 包</small>
                </strong>
              </div>
              <button
                className="text-button"
                disabled={!buyable||!trading||!remaining}
                onClick={() => product && p.buy(product)}
              >
                电话订货 <ShoppingBag size={15} />
              </button>
            </div>
            <div className="box-configuration">{!supply.introduced?'接待结束后，找林经理开通订货':
              <>供货 Lv.{progress.unlocked} · 今日余 {remaining} / {progress.unlocked} 盒{supply.ordered>0&&<small> · 明早到货 {supply.ordered} 盒</small>}</>}</div>
            {openable && <>
            <button
              className="button primary open-button"
              disabled={!playable || !openable || stock < quantity}
              onClick={() => p.open(quantity)}
            >
              <Sparkles size={18} />
              {stock < quantity ? "库存不足" : quantity===BOX_PACKS?'打开一盒':'打开一包'}
            </button>
            </>}
            {supply.introduced&&selected && !unlocked && <div className="pack-license">
              <span>{openable&&stock>0?'现货可开 · ':''}{!next ? `前置系列 · ${CURATED_PACKS[packIndex(selected.id) - 1]?.name}` : p.state.cash < selected.unlockCost ? `资金缺口 ${money(selected.unlockCost - p.state.cash)}` : '开放本系列订货 · 每日额度 +1 盒'}</span>
              <button className="button primary" disabled={!next || !trading || p.state.cash < selected.unlockCost} onClick={() => p.act({ type: 'UNLOCK_PACK', setId: selected.id, id: newId() }, `${selected.name} 已开放订货`)}>
                <LockKeyhole size={15}/>供货升至 Lv.{packIndex(selected.id)+1} · {money(selected.unlockCost)}
              </button>
            </div>}
            {!selected && !openable && <p className="coverage-warning">仅供图鉴查阅</p>}
            {data.partial ? (
              <p className="coverage-warning">
                卡池未完整 · {data.cards.length} 张可抽取
              </p>
            ) : null}
            <div className="pack-desk-tools">
              <button type="button" aria-label="系列卡牌预览" disabled={!playable} onClick={() => setPreviewsOpen(true)}><Sparkles size={15}/>卡牌预览</button>
              <button type="button" aria-label="查看完整卡池" disabled={!data||p.loading||data.set.id!==p.setId} onClick={() => setCatalogOpen(true)}><Grid2X2 size={15}/>完整卡池</button>
              <button type="button" ref={ratesButton} disabled={!playable} aria-haspopup="dialog" onClick={() => setRatesOpen(true)}><Layers3 size={15}/>稀有度爆率</button>
            </div>
          </section>
        </div>
      )}
      {catalogOpen && data ? <Modal title={`${selected?.name??displaySetName(data.set.name)} · 卡牌图鉴`} wide onClose={()=>setCatalogOpen(false)}><Catalog {...p}/></Modal>:null}
      {previewsOpen && data && !p.loading ? (
        <Modal title="系列卡牌预览" onClose={() => setPreviewsOpen(false)} wide>
        <section className="featured-cards">
          <div className="preview-card-row">
            {[...data.cards]
              .filter((c) => c.image)
              .filter((c, i, all) => {
                const key = c.localId;
                return all.findIndex((a) => a.localId === key) === i;
              })
              .sort((a, b) => Number(b.localId) - Number(a.localId))
              .slice(0, 6)
              .map((c) => (
                <button key={c.id} onClick={() => p.detail(c)}>
                  <CardImage src={c.image} name={displayName(c.name, c.language)} />
                  <span title={displayName(c.name, c.language)}>{displayName(c.name, c.language)}</span>
                  <div className="preview-card-meta">
                    <small>#{c.localId}</small>
                    <PullTierBadge card={c} />
                  </div>
                  <div className="preview-card-price" aria-label="未评级定价">
                    <strong>{money(cardValue(c))}</strong>
                  </div>
                </button>
              ))}
          </div>
        </section>
        </Modal>
      ) : null}
      {ratesOpen && data ? <Modal title="稀有度爆率" onClose={closeRates}>
        <div className="pull-rates-set">
          <strong>{selected?.name ?? displaySetName(data.set.name)}</strong>
          <span>{data.set.id} · 日文 · 每包 {size} 张</span>
        </div>
        <PackPullRates cards={data.cards} size={size} />
        {quantity===BOX_PACKS&&<p className="pull-rates-pool-note">每盒保底 3 张 AR 以上，另有 1 张 SR 以上。宝藏包另计。</p>}
        {data.warning || data.partial ? <p className="pull-rates-pool-note">{data.warning || '本系列部分卡牌缺图，仅从已提供卡图的卡池抽取。'}</p> : null}
      </Modal> : null}
    </div>
  );
}
