import * as React from 'react'
import { readFileSync } from 'node:fs'
import { GUIDE_LINKS } from '../../src/components/TitleContent'
import { CURATED_PACKS, type CuratedPack } from '../../src/game/pack-catalog'
import { money } from '../../src/game/catalog'
import { BOX_PACKS, BOX_SIZE } from '../../src/game/random'
import { cardRarityLabel, sealedPackRates, treasurePackRates, TREASURE_PACK_CHANCE } from '../../src/game/pull-rates'
import { SHOP_TIERS } from '../../src/game/shop-tiers'
import { postalRate } from '../../src/game/agency-pricing'
import { gradeStep } from '../../src/game/grading-instrument'
import { AGENCIES } from '../../src/game/business'
import { cardValue } from '../../src/game/valuation'
import { chineseCardName } from '../../src/lib/card-names'
import type { SetResponse } from '../../src/game/types'

export type Guide = {
  path: string
  title: string
  description: string
  body: React.ReactNode
}

const percent = (p: number) => Number((p * 100).toFixed(3)) + '%'
const packPath = (pack: CuratedPack) => '/guides/packs/' + pack.id.toLowerCase() + '/'
const boxCost = (pack: CuratedPack) => money(pack.cost * BOX_PACKS)
const unlockTotal = (index: number) => CURATED_PACKS.slice(0, index + 1).reduce((n,p) => n + p.unlockCost, 0)
const [start, packs, odds, grading, shops] = GUIDE_LINKS

function Table({ columns, children }: { columns: string[], children: React.ReactNode }) {
  return <div className="scroll"><table>
    <thead><tr>{columns.map(name => <th key={name} scope="col">{name}</th>)}</tr></thead>
    <tbody>{children}</tbody>
  </table></div>
}

function packPage(pack: CuratedPack, index: number): Guide {
  const data: SetResponse = JSON.parse(readFileSync('public/data/ja-' + pack.id + '.json', 'utf8'))
  const cards = data.cards.filter(c => c.id && c.image)
  if (!cards.length || cards.some(c => c.setId !== pack.id)) throw Error('卡池数据不匹配 ' + pack.id)
  const normal = sealedPackRates(cards, BOX_SIZE)
  const special = treasurePackRates(cards)
  const previous = CURATED_PACKS[index - 1]
  const next = CURATED_PACKS[index + 1]
  const label = pack.id + ' ' + pack.name
  return {
    path: packPath(pack),
    title: label + ' 卡牌图鉴与开包概率',
    description: pack.highlight + '查阅' + label + ' 在游戏中收录的 ' + cards.length + ' 张卡牌、编号和稀有度，每盒进货价 ' + boxCost(pack) + '。以下数据仅适用于模拟器。',
    body: <>
      <div className="jump"><a href="#rates">查看各档概率 ↓</a><a href="#cards">查找卡号与卡名 ↓</a></div>
      <h2>怎么解锁{pack.name}？</h2>
      <p>{previous
        ? <>先解锁 <a href={packPath(previous)}>{previous.name}</a>，再在开包页支付 {money(pack.unlockCost)}。从新档开始逐个解锁到这里，共需 {money(unlockTotal(index))}，另买一盒需要 {boxCost(pack)}。</>
        : <>新店默认开放这个系列，开局自带两盒。先在柜台点「开包」，选中{pack.name}，再点「打开一盒」。库存用完后可点「补货」。</>}
        {next && <>下一档为 <a href={packPath(next)}>{next.id} {next.name}</a>。</>}</p>
      <h2 id="rates">每个卡位的抽取概率</h2>
      <p>普通包有 {normal.ordinarySlots} 个普通位和 {normal.rareSlots} 个稀有位。每包有 {percent(special.chance)} 的机会变成宝藏包，届时所有卡位都按宝藏位一栏抽取。表中为整盒保底调整前的单个卡位概率。</p>
      <Table columns={['游戏档位','卡数','普通位','稀有位','宝藏位']}>
        {normal.tiers.map((t,i) => <tr key={t.id}>
          <th scope="row">{t.label}</th><td>{t.cards.length}</td>
          <td>{percent(t.probability)}</td><td>{percent(t.rareProbability)}</td><td>{percent(special.tiers[i].treasureProbability)}</td>
        </tr>)}
      </Table>
      <p>查看<a href={odds.path}>整盒保底与宝藏包规则</a>，或<a href={packs.path}>对比其他系列的进货成本</a>。</p>
      <h2 id="cards">{label} 卡牌列表</h2>
      <p>可用浏览器的「在页面中查找」搜卡名或编号。列表取自游戏内置日版卡池，可能缺少部分实体卡。{normal.inferredCount > 0 && <>其中 {normal.inferredCount} 张按编号或卡名等信息推定档位。</>}卡值为未评级的游戏基础估值，实际成交价会随行情和议价改变。</p>
      <Table columns={['编号','卡名','稀有度','游戏卡值']}>
        {cards.map(c => <tr key={c.id}><th scope="row">{c.number || c.localId}</th>
          <td>{chineseCardName(c) ?? c.name}</td><td>{cardRarityLabel(c)}</td><td>{money(cardValue(c))}</td>
        </tr>)}
      </Table>
      <p>游戏更新卡池后可能有差异，可在开包页的「完整卡池」和「稀有度爆率」中核对当前版本。</p>
    </>,
  }
}

export function buildGuides(): Guide[] {
  return [
    {
      path: start.path, title: '卡店经营新手攻略，第一天怎么开店？',
      description: '用初始的两盒太晶庆典 ex 开出第一批单卡，学会上架、柜台议价和每日结算。这里也说明浏览器存档怎么备份、换电脑后怎么继续玩。',
      body: <>
        <h2>先开一盒，留一盒</h2>
        <p>在<a href="/">游戏首页</a>选「新建游戏」，给存档起名，点「开始经营」。新店有 ¥5,000 现金和 {BOX_PACKS * 2} 包太晶庆典 ex。读完今日简报再去柜台，先看今天的行情和到店人数。</p>
        <p>点「开包」后选择 <a href={packPath(CURATED_PACKS[0])}>SV8a 太晶庆典 ex</a>，点「打开一盒」。一次会用掉 {BOX_PACKS} 包，得到 {BOX_PACKS * BOX_SIZE} 张卡。第一批货已经够你熟悉货架，余下的一盒可以等卖出几张再拆。</p>
        <h2>从收藏册到第一笔成交</h2>
        <p>在货架选出想卖的单卡，填写标价并上架。先放几张价格不同的卡，留下你想收藏的版本。顾客来买卡时，先看参考价，点「推荐售价」可以填入报价，再提交议价。</p>
        <p>买家还价时留意你的进价。一张花 ¥200 收来的卡卖到 ¥260，差价是 ¥60。若还花了送评费，也要先扣掉这笔成本。背包里卡牌的估值要等成交后才能拿来交租。</p>
        <h2>打烊后怎样保存进度？</h2>
        <p>把手上的交易处理完再打烊，提前打烊会放弃剩余客人。入夜后点「结算」，在后街则选「结束今天并结算」。结算成功才会保存当天进度。下次进入首页可选「继续游戏」。</p>
        <p>浏览器存档保存在当前设备和站点下。换电脑、换网址或清理浏览器数据前，先到「加载存档」导出 JSON。在新网址打开「加载存档」，点「导入存档」并选中备份文件，需要有空存档位。</p>
        <h2>第一周该留多少钱？</h2>
        <p>街角旧铺每 7 个营业日收租 {money(SHOP_TIERS[0].rent)}。若准备再进一盒太晶庆典 ex，还要留 {boxCost(CURATED_PACKS[0])}。想扩店时，先查<a href={shops.path}>各店铺的声望、营业额和租金要求</a>。</p>
      </>,
    },
    {
      path: packs.path, title: '日版 PTCG 卡包图鉴与解锁顺序',
      description: '从太晶庆典 ex 到 TAG TEAM GX 全明星，比较七个系列的单次解锁费、累计解锁费和整盒进货价。点系列名可查询卡号、稀有度和模拟开包概率。',
      body: <>
        <h2>各系列要花多少店铺资金？</h2>
        <p>在「开包」里按下表顺序解锁。解锁只需付一次，卡包要另外进货。每盒 {BOX_PACKS} 包，整盒模式下每包 {BOX_SIZE} 张。表里所有金额都是游戏币。</p>
        <Table columns={['系列图鉴','本档解锁','累计解锁','每盒进货']}>
          {CURATED_PACKS.map((p,i) => <tr key={p.id}><th scope="row"><a href={packPath(p)}>{p.id} {p.name}</a></th>
            <td>{p.unlockCost ? money(p.unlockCost) : '默认开放'}</td><td>{money(unlockTotal(i))}</td><td>{boxCost(p)}</td>
          </tr>)}
        </Table>
        <h2>想开宝可梦 151，应该存多少钱？</h2>
        <p>如果你只解锁了第一档，需依次解锁 VSTAR 宇宙、VMAX 巅峰和宝可梦 151。三笔合计 {money(unlockTotal(3))}，再加一盒 {boxCost(CURATED_PACKS[3])}，共需 {money(unlockTotal(3) + CURATED_PACKS[3].cost * BOX_PACKS)}。之前已付的解锁费可以扣掉。</p>
        <p>如果你只想先看看能抽到哪些卡，直接点表里的系列名。想知道为什么有的系列没有金卡，可以读<a href={odds.path}>卡位概率与整盒保底说明</a>。</p>
      </>,
    },
    {
      path: odds.path, title: 'PTCG 开包概率，宝藏包和整盒保底怎么算？',
      description: '宝藏包按包判定，普通位和稀有位分别抽取。用一盒 20 包的例子，算一算遇到宝藏包的概率，再看整盒保底会补哪些档位。',
      body: <>
        <h2>一盒至少开到一个宝藏包的概率</h2>
        <p>如果系列里有可用的宝藏档卡牌，每包独立判定，概率为 {percent(TREASURE_PACK_CHANCE)}。一盒 {BOX_PACKS} 包全部落空的概率是 {percent(1 - TREASURE_PACK_CHANCE)} 的 {BOX_PACKS} 次方。用 1 减去这个结果，得到至少遇到一次的概率约为 <strong>{percent(1 - (1 - TREASURE_PACK_CHANCE) ** BOX_PACKS)}</strong>。</p>
        <p>即使前一盒全部落空，下一包的概率也不变。宝藏包只从当前卡池存在的插画／闪卡、高稀有、特别珍藏、金卡四档抽取，同一包内可以抽到重复卡。</p>
        <h2>为什么同一档有三列概率？</h2>
        <p>以<a href={packPath(CURATED_PACKS[0])}>太晶庆典 ex 的概率表</a>为例，普通包前 {BOX_SIZE - 1} 张按普通位抽，最后一张走稀有位。稀有位优先从双稀有及以上档位抽取，若没有可用卡，就取该系列的最高档。只有抽中宝藏包才使用宝藏位。</p>
        <p>表里每行表示抽中这一档的概率。想估算指定编号在某个卡位出现的概率，还需要除以这一档可用的卡牌数量。空档不会参与抽取。</p>
        <h2>一整盒会保底出什么？</h2>
        <p>整盒抽完后，只检查普通包。先预留 1 张高稀有或以上，再检查另外 3 张是否达到插画／闪卡或以上。有足够好卡就保留原结果，缺少的名额才用低档卡位补。宝藏包单独计算。</p>
        <p>这条规则没有指定必出的卡名或编号。可以先到<a href={packs.path}>日版卡包图鉴</a>确认想收的卡属于哪个系列。</p>
      </>,
    },
    {
      path: grading.path, title: '卡片评级攻略，送评要多少钱、几天返件？',
      description: '对比游戏中 CCIC、PCG、CGC、BGS 和 PSA 的开放等级、普通与加急费用。看看如何用卡片品相和送评成本判断一张卡值不值得送评。',
      body: <>
        <h2>为什么还不能送评？</h2>
        <p>店铺达到 Lv.3 且累计营业额达到 ¥3,000 后，进入「卡片评级」。先用放大镜查看正反两面，留意边角、白点和表面刮痕。同一时间最多有 3 张卡在送评，满额时先等一张返件。</p>
        <h2>五家机构的游戏内费用</h2>
        <Table columns={['机构','等级','普通 · 7 天','加急 · 3 天','分数间隔']}>
          {AGENCIES.map(a => <tr key={a.id}><th scope="row">{a.id}</th><td>Lv.{a.level}</td>
            <td>{money(postalRate(a.id).fee)}</td><td>{money(postalRate(a.id,'fast').fee)}</td><td>{gradeStep(a.id)}</td>
          </tr>)}
        </Table>
        <p>返件时间按游戏营业日计算。如遇某家机构暂停收件，先看「今日简报」中的恢复日期。</p>
        <h2>一张卡值得加急吗？</h2>
        <p>假设有买家愿意用 ¥500 买走未评级的卡，选择 CCIC 普通送评花 ¥180。若只比较两条出售路径，返件后要卖到 ¥680 才能抵消送评费。加急多花 ¥90，能提前 4 个营业日拿到卡。</p>
        <p>评级可能降低估值。想赶在某天前回笼资金，先确认<a href={shops.path}>下一次交租与搬迁的预算</a>，再决定是否值得占用资金和送评名额。</p>
      </>,
    },
    {
      path: shops.path, title: '卡店搬迁攻略，从街角旧铺到豪华大厦 60F',
      description: '查七家店的等级、声望、累计营业额、搬迁费和周租。满足条件后，在营业前完成搬迁，逐站解锁豪华大厦顶层。',
      body: <>
        <h2>搬迁按钮为什么点不了？</h2>
        <p>在营业前的简报中打开搬迁路线，或点柜台招牌旁的店铺等级。逐项核对下一站的等级、声望和累计营业额，结清欠租，确保手上现金足够支付一次性搬迁费。当天已经营业就要等次日开店前再办。</p>
        <Table columns={['店铺','等级','声望','累计营业额','搬迁费','周租']}>
          {SHOP_TIERS.map(t => <tr key={t.tier}><th scope="row">{t.name} {t.tier >= 5 && t.floor}</th>
            <td>{t.level}</td><td>{t.reputation}</td><td>{money(t.revenue)}</td><td>{money(t.fee)}</td><td>{money(t.rent)}</td>
          </tr>)}
        </Table>
        <h2>第一次搬店的预算</h2>
        <p>新店达到 Lv.2、声望 35、累计营业额 ¥1,200 后，还得备好 ¥6,000 搬迁费。搬去街区卡牌店以后周租为 ¥500。如果还想留出一盒太晶庆典 ex 的进货款，建议至少备好 {money(SHOP_TIERS[1].fee + SHOP_TIERS[1].rent + CURATED_PACKS[0].cost * BOX_PACKS)}，另外再预留工资。</p>
        <p>每 7 个营业日交一次房租。前期可先用<a href={start.path}>新手开店攻略</a>里的初始库存周转，等现金充足再考虑<a href={packs.path}>解锁下一档卡包</a>。到达顶层后仍能继续经营。</p>
      </>,
    },
    ...CURATED_PACKS.map(packPage),
  ]
}
