import { AGENCIES } from '../game/business'
import { GEM_PREMIUM, GRADING_TIERS, gradingSurcharge, perfectGradeValue, postalRate } from '../game/agency-pricing'
import { money } from '../game/catalog'
import { CURATED_PACKS } from '../game/pack-catalog'
import { STARTER_SUPPORT_LIMIT, STARTER_VALUE_FLOOR, SUGGESTED_CASH_RESERVE } from '../game/pack-support'
import { LEVEL_NAMES, LEVEL_THRESHOLDS } from '../game/progression'
import { PULL_TIERS, TREASURE_PACK_CHANCE } from '../game/pull-rates'
import { APPRAISER_MAX_STAMINA, STAFF_ROLES } from '../game/staff'
import { APPRAISAL_COST, SKILL_THRESHOLDS } from '../game/owner'
import { CONSIGNMENT_COMMISSION, consignmentSettlement } from '../game/consignment'
import { PEER_BULK_DISCOUNT } from '../game/peer-supply'
import { gradeRange, GRADING_INSTRUMENT } from '../game/grading-instrument'
import { scoring } from '../game/scoring'
import { SUBJECT_FACTORS } from '../game/card-subject'
import { POPULAR_POKEMON, RARITY_PRICES, popularityOf, rarityBasePrice, seriesPremium } from '../game/market-prices'
import { gradeMultiplier } from '../game/valuation'
import pricing from './balance/pricing.json'
import grading from './balance/grading-prices.json'
import { blindPool, warehouse, weekly } from './balance/auctions.json'
import { detection, market, restoration, visitors } from './balance/market.json'
import { peer } from './balance/packs.json'
import { bulk, buyer, counterfeit, negotiation, openingCollector, pickup } from './balance/trading.json'
import { BLIND_RETURN_RATE } from '../game/after-hours'
import { REPORT_REPUTATION_GAIN } from '../game/reception'
import { RESIDENT } from '../game/resident'
import { SHOP_TIERS } from '../game/shop-tiers'
import { COLLECTOR_PREMIUM } from '../game/customer-psychology'
import { featureUnlocked, UNLOCK_GUIDES } from '../game/unlocks'
import { unlockLevel } from '../game/progression'
import type { GameState } from '../game/types'

export const ENCYCLOPEDIA_CATEGORIES = [
  { id: 'start', label: '经营入门' },
  { id: 'counter', label: '柜台交易' },
  { id: 'packs', label: '开包与收藏' },
  { id: 'staff', label: '店长与员工' },
  { id: 'grading', label: '品相与评级' },
  { id: 'world', label: '闭店与资料' },
] as const

export type EncyclopediaCategory = typeof ENCYCLOPEDIA_CATEGORIES[number]['id']
export interface EncyclopediaSection {
  heading: string
  paragraphs?: string[]
  steps?: string[]
  table?: { headers: string[]; rows: string[][] }
  note?: string
  links?: { label: string; href: string }[]
}
export interface EncyclopediaArticle {
  id: string
  category: EncyclopediaCategory
  title: string
  summary: string
  keywords: string
  sections: EncyclopediaSection[]
  related: string[]
}

const starterPack = CURATED_PACKS[0]
const supportFloor = money(Math.ceil(starterPack.cost * STARTER_VALUE_FLOOR))
const psaExample = perfectGradeValue(500, 'PSA')
const points = (rate: number) => Number((rate * 100).toFixed(6))
const percent = (rate: number) => points(rate) + '%'
const consignmentExample = consignmentSettlement({
  id:'example', kind:'card', name:'示例卡', quantity:1, price:1200, basePrice:1000,
  consignment:{owner:'委托人', agreedPrice:1000, commission:CONSIGNMENT_COMMISSION, expiresDay:3},
})
const { owner, staff, unchangedPercent } = restoration
const repairFees = [0,1,2].map(n=>money(restoration.initialFee+n*restoration.extraFeePerRepair)).join('、')
const repairRisk = `每多一次修复，识别率增加 ${points(detection.perExtraRepair)} 个百分点，上限 ${percent(detection.maximum)}。`
const gradingExamples = AGENCIES.map(({id}) => {
  const { floor, step } = scoring.agencies[id]
  const { min, max } = gradeRange({version:1, defects:[{
    id:'example', kind:'edge', severity:1, face:'front', x:0, y:50, size:1, angle:0,
  }]}, id)
  return `${id} 最低 ${floor} 分，${step===1?'只给整数分':'支持半分'}，仅一处轻微白点时可得 ${min===max?min:min+' 或 '+max} 分。`
}).join('')
function marketChange({base, steps, stepSize}: typeof market.rising) {
  const changes = [Math.abs(base-1), Math.abs(base+(steps-1)*stepSize-1)]
  return [...new Set(changes.sort((a,b)=>a-b).map(percent))].join('–')
}
const popularityBands = [...new Set(POPULAR_POKEMON.map(p => p.multiplier))].sort((a,b) => a-b)
const popularity = (name: string) => popularityOf({ name }).multiplier
const sarPrice = (name: string) => money(Math.max(pricing.minimumPrice, RARITY_PRICES.special * popularity(name)))
function feeBand(limit: number, previousLimit: number) {
  const amount = Number.isFinite(limit) ? limit : previousLimit
  const prefix = Number.isFinite(limit) ? '≤' : '>'
  if (amount % 10000 === 0) return prefix + amount/10000 + '万'
  if (amount % 1000 === 0) return prefix + amount/1000 + '千'
  return prefix + amount
}

export const ENCYCLOPEDIA_ARTICLES: readonly EncyclopediaArticle[] = [
  {
    id: 'first-day', category: 'start', title: '第一天，怎样经营小店？',
    summary: '先零售、再开包，为小店留下周转资金。', keywords: '新手 初始资金 起步 赚钱 破产 入门',
    sections: [
      { heading: '小店的第一笔家底', paragraphs: ['新店拥有 ¥5,000 和两盒赠品，共 40 包。点背景里的卡包架去开包，点单卡柜去理货。桌上蓝色卡册管理收藏，账簿查看收支，奖杯查看技能与成就。Lv.2 解锁工作室工具箱，Lv.3 解锁评级放大镜。按 Esc 或点 × 回到柜台。'] },
      { heading: '推荐的营业顺序', steps: ['跟周叔打过招呼，拆一盒赠品，再到卡册挑卡上架。', '回到柜台，逐位接待买家、收卡卖家和寄售客户，每张卡单独议价、结账。', '接待完顾客，收下林经理的名片，预订明天要拆的卡盒。', '整理库存后打烊进入夜间，再选择结束今天并结算。'], note: `开包并不保证赚钱。建议保留 ${money(SUGGESTED_CASH_RESERVE)} 周转资金，避免一次把钱全部用于开包或解锁。` },
    ], related: ['day', 'trade', 'support'],
  },
  {
    id: 'day', category: 'start', title: '营业、暂停与打烊',
    summary: '先读早报再开门，打烊后查看统计账册。', keywords: '日报 早报 新闻 每日 次日 离线 迎客 暂停 结算 时间 每周 每月 统计',
    sections: [
      { heading: '营业前的每日新闻', paragraphs: ['新店与每个新营业日先展示报纸式早报，汇总实际来客人数、当日行情、昨日营业收入、员工到岗与已付工资，以及房租和评级事项。未解锁的业务不在报纸中预告。点击「开始营业」翻开营业牌，客人才会进店；读报期间两处柜台与自动理货全部暂停。', '结束今天并结算后，先看营业报告，再读次日早报。早报中的租金仅作提醒，仍由周叔到店收取。'] },
      { heading: '客人怎样来店？', paragraphs: ['每天生成有限的客户队列，买家、卖家和寄售客户依次到店。声望影响客流，付薪导购从下一次生成客户名单起增加来客。当天已生成的身份、钱包与卖家卡牌不会因刷新重抽。'] },
      { heading: '接待什么时候暂停？', paragraphs: ['只有游戏在前台、继续迎客且没有弹窗时，才推进接待、员工收银与自动理货。打开收藏册、货架、百科等窗口，切到浏览器后台或暂停迎客，都会暂停自动工作。关闭窗口后继续接待，没有离线销售。'] },
      { heading: '打烊以后', paragraphs: ['打烊结束当日接待，尚未完成的交易取消。夜间选择结束今天并结算，会保存进度并打开统计账册。可查看现金结余与收支明细，也可切换周、月与累计统计。关闭或按 Esc 后才进入次日早报；未读统计随存档保留，刷新不会跳过或重复结算。', '下一天恢复店主体力，员工每日次数重置，并尝试支付员工工资；这些工资归入次日，不计入前一天报告。评级按营业日推进。'], note: '店铺 Lv.2 后可在夜间选择一场拍卖或前往一家福袋店，两种活动共用当晚名额。' },
    ], related: ['auction', 'staff', 'save'],
  },
  {
    id: 'levels', category: 'start', title: '店铺等级与解锁',
    summary: '每搬一次店升一级，逐步开放员工和评级机构。', keywords: '升级 经验 营业额 门槛 货架 容量',
    sections: [
      { heading: '等级如何增长？', paragraphs: [`柜台销售与预约取卡的收入增加等额店铺经验和累计营业额。寄售只按店铺赚取的差价与佣金计算。一键出售按实际回款计入营业额，当天每满 ${money(bulk.revenuePerXp)} 获得 1 经验。进货、解锁卡包、新手补贴都不会增加经验。出售柜大小由地点决定。散卡、每摞卡包各占 2×3 格，评级卡占 3×4 格。累计经验达到门槛后，还需满足租约条件并在开门前签约搬迁。每搬一站升一级，经验保留。`], table: { headers: ['搬迁后等级', '店铺', '所需累计经验'], rows: LEVEL_THRESHOLDS.map((xp, index) => [`Lv.${index + 1}`, LEVEL_NAMES[index], xp.toLocaleString('zh-CN')]) } },
      { heading: '主要功能门槛', steps: ['Lv.2：导购、处理完来客后的拍卖与福袋。', 'Lv.3：收银员、鉴定师；累计营业额达到 ¥3,000 后可从 CCIC 开始送评。', `Lv.4：修复员、PCG，以及收银员自动补货与定价。Lv.5：制假员和 CGC。Lv.${GRADING_INSTRUMENT.level} 可购置评级仪。`, 'Lv.6：BGS；Lv.7：PSA。'], note: '卡包路线使用独立的付费许可，不能用店铺等级跳过解锁费。百科随店铺等级开放，升级后周叔会介绍新本领。' },
    ], related: ['journey', 'staff', 'grading', 'pack-route'],
  },
  {
    id:'journey',category:'start',title:'登顶主线：向云端开店',
    summary:'从街角旧铺出发，逐站搬迁到豪华大厦顶层。',keywords:'主线 通关 登顶 豪华大厦 楼层 店铺 背景 柜台 搬迁 装修 租金',
    sections:[
      {heading:'每一站，都是新的风景',paragraphs:['主线目标是把卡牌小店开到豪华大厦的 60 层顶层。点击柜台招牌旁的「店铺搬迁」，或早报上的「店铺与登顶主线」，查看整条路线与每家店的像素预览。各站有不同的墙面、窗景、陈列柜和前景柜台，保留原来的正面柜台视角与高清卡牌。'],table:{headers:['地点','搬迁后等级','搬迁装修费','每七天房租','出售柜尺寸','买家加成'],rows:SHOP_TIERS.map(t=>[t.area,`Lv.${t.level}`,money(t.fee),money(t.rent),`${t.cabinet.columns}×${t.cabinet.rows}`,`+${t.guests}`])}},
      {heading:'开门前，拿到新店的钥匙',paragraphs:['先结清欠租，达到下一站的经营经验、声望与累计营业额条件，再于营业前支付一次装修搬迁费。只能逐站签约，不能跳级或退回旧店；所有店铺随时可以预览。营业中可以查看路线，实际搬迁需等下一日开门前。', '搬迁费用记入实际付款日的开销，不增加营业额、经验或可出售资产。货架加成立即生效；客流加成从下一次生成名单生效，买家总数最高 24 位。已经生成的客人、钱包与卡牌不会重抽。下个七日租期按新店周租收费，已出的账单金额保持原样。'],note:'旧存档保留原店址、租金和已有功能。没有店址记录时从街角旧铺开始。'},
      {heading:'抵达顶层以后',paragraphs:['签约云端殿堂时完成主线，记录抵达日期。你可以继续自由经营、收集卡牌，已完成的主线不会重复扣款或因刷新丢失。']},
    ],related:['levels','resident','finance'],
  },
  {
    id: 'resident', category: 'start', title: '周叔：七日房租与成长指导',
    summary: '固定来访的房东兼老店长，每七天收租，升级时介绍新本领。', keywords: '房东 周叔 房租 租金 欠租 补缴 升级 教学 指导',
    sections: [
      { heading: '七天一张租单', paragraphs: [`周叔的姓名与形象固定，是小店房东，也是一位退休卡店店长。第 7、14、21 天依次来收租，街角旧铺每期 ${money(RESIDENT.rent)}，搬迁后按新店周租收费。来访不会占用普通客户名额，也不会改动客户钱包和卡牌。`, '他会等店长当前客人的整批卡处理完再出场。付租不消耗体力，不增加营业额或经验；房租记录在付款当天的开销里。'] },
      { heading: '周转金不够怎么办？', paragraphs: ['可以先记账，让周叔离开，稍后在经营账本补缴。欠租不会因刷新消失，跨到下一租期会继续累计；补缴一次付清当前欠租，不会重复收费。'] },
      { heading: '升级时的老店长课堂', paragraphs: ['每次搬迁升级后，周叔会介绍新开放的本领。可以直接翻开相应手册，读完继续营业。尚未解锁的功能入口、工作台、岗位和相关百科会暂时隐藏。', '来访、欠租与指导完成记录保存在原存档；完成的指导不会因刷新重播。旧店铺不会追收更新前的历史租期，也不会重播过去等级的指导。'] },
    ], related: ['levels', 'finance', 'day'],
  },
  {
    id: 'finance', category: 'start', title: '总资产、收益与每日开销',
    summary: '查看资产曲线、收益日历，以及日／周／月／累计统计。', keywords: '利润 财务 账单 钱 收入 费用 经营中心 走势图 统计 结余 每日 每周 每月 游戏统计',
    sections: [
      { heading: '总资产怎么算？', paragraphs: ['总资产 = 现金 + 自有卡包库存参考值 + 预付货款 + 自有单卡当前行情值。包含在架商品和待评卡，排除客户寄售卡。提高货架标价不会直接提高总资产。'] },
      { heading: '收益与开销', paragraphs: ['每日收益按现金流计算：当日收入减去全部开销。进货、收卡与房租都属于开销。员工工资、解锁、拍卖、修复和送评也会记账。寄售只记店铺差价与佣金，委托人所得不计入店铺收入。未卖出的卡牌升值不计为现金收入。这个数字不是扣除售出商品成本后的会计利润。', '收益日历每期 28 个营业日。点击日期查看逐笔流水，切换只看开销可追踪花钱的去向。财务保留最近 365 个有记录的营业日，更早收支转为分类累计归档；游戏统计包含归档总额。旧档缺少或截断的流水会注明不完整，不补造历史数据。'] },
      { heading: '统计账册', paragraphs: ['每天打烊自动展示，也可在经营账本点击「营业统计」随时复看。左侧切换每日、每周、每月和游戏累计统计，周从第 1 天起每 7 天一组，游戏月每 28 天一组，未结束的周期只汇总到报告日。点击分类查看逐笔收支，用前后箭头翻看保留范围内的其他周期。', '结余使用实际现金口径，进货在付款日计支出，不因暂时持有库存而隐藏；次日工资不混入昨日。打烊统计页脚显示的是报告日现金快照，关闭统计不会再次扣款、发卡或发工资。'] },
      { heading: '单张卡的价格去哪看？', paragraphs: ['卡牌价格走势放在收藏册的单卡条目中，点击「价格走势」查看参考价变化与当前市场事件，最多保留最近 180 个有记录的营业日。'] },
    ], related: ['market', 'consignment', 'collection'],
  },
  {
    id: 'trade', category: 'counter', title: '一位客人，多张卡，逐张结账',
    summary: '聊价格、逐张结算，每笔成交亮出收益。', keywords: '购买 出售 收购 批量 一键出售 回收 重复卡 预约 整篮 陪验 收录 议价 谈判 报价 钱包 现金 预算 利润 收益 回报率 成本 赚 亏',
    sections: [
      { heading: '从开第一盒到验第一张卡', paragraphs: ['首日开盒后，去卡册挑一张中价卡上架。点结算区的卡，尝试加价 10% 还价。下一位卖家到店时，把第一张卡翻到背面，放大检查右上角。污点只说明品相，请周叔免费验真后再决定是否收购。', '卡册的「理货与预约」可批量上架最多 6 张推荐价 ¥10–125 的未评级真卡。买家剩余 2–4 张卡若都是标价、行情价不超过 ¥30 的自有未评级真卡，可一次接受整篮逐张出价。'] },
      { heading: '明天谁来取卡？', paragraphs: [`在「卡册 → 理货与预约」支付 ${money(pickup.accessFee)} 永久开通收藏家预约。开通后简报每天公布求购方向，可在卡册预约一张符合条件的未评级真卡，打烊前可以取消。卡会单独保管，次日开始营业时按锁定价格自动成交。`, `预约基础加价 ${pickup.basePercent}%，每次搬迁再加 ${pickup.perTierPercent} 个百分点。「完整卡池」里可筛选缺卡。每个系列收录达到 ${pickup.milestones.map(percent).join('、')} 时，预约各多加 ${pickup.perMilestonePercent} 个百分点。出售后收录记录仍然保留。`] },
      { heading: '一键出售还是上架？', paragraphs: [`一键出售适合清理重复卡。回收商只收参考价低于你所设上限的卡，按参考价的 ${percent(bulk.rate)} 向下取整，每张至少 ${money(bulk.minPrice)}。勾选「每种卡保留 1 张」后会在符合条件的卡里每种留一张，优先留真卡。`, `街角旧铺每天有 ${money(bulk.dailyBudgets[0])} 回收额度，搬迁后按新店额度计算。优先收低价卡，超过额度的留在卡册。好卡可上架找偏爱它的买家，或等明天恢复额度。`] },
      { heading: '看懂你的柜台', paragraphs: ['中央窗口每次接待一位训练家，点击人物或姓名查看心理档案。人物下方是全宽结算区，再下方的出售柜显示店主真实在售库存。', '普通卡占 2×3 格，评级卡占 3×4 格，成交或补货后同步更新。点击本次结算卡打开交易窗口，可拖动标题栏移动，右上角 × 或 Esc 收起；再次点卡重开，报价草稿保留。放大检查与鉴定在交易窗口内，估价和验卡结论直接展示。在卡册点「上架」，在主柜台出售柜点「理货」改价或下架。'] },
      { heading: '柜台的交易顺序', steps: ['每位客户带来一批交易需求。卖家通常带 2–4 张卡，桌面按顺序展示。', '点击当前卡牌，查看客户出价、估价和验卡结论，选择鉴定、交谈、报价或直接接受；首单收藏家和需求客会展示预算。', '成交后才扣款或收款，并转移这一张卡；也可以只跳过当前张。', '处理完整批卡后，客人短暂停留再自动离店，也可点击送客立即结束。还有待处理卡时，继续下一张；婉拒整位客户会结束剩余交易。'], note: '所有客人离开后，柜台恢复空闲。暂停迎客或打开内容窗口会暂停自动离店，关闭窗口或继续迎客后恢复。' },
      { heading: '这一笔，赚了多少？', paragraphs: ['手动售出会弹出结算牌，突出本笔收益与成本回报率，按 Enter、Esc、× 或确认按钮继续。例：成本 ¥200 的卡卖出 ¥500，利润为 +¥300、成本回报率 +150%。亏损显示红字，保本显示零收益。结算牌打开期间暂停两处柜台，下一张不会自动结算；收银员售出使用自动消失的小提示，继续接待。', '收购与寄售签约不弹收益牌，售出后才显示实际利润或寄售差价与佣金。卡片成本包括实际收购价、分摊的开包或拍卖成本、福袋购买价及该卡的送评、修复与伪装费用。开包补贴抵减分摊成本，初始赠送卡包成本为零；房租、工资等店铺开销不摊入单卡利润。', '同系列卡包采用加权平均进货成本，上架、下架、员工补货保留成本。开包及整批拍卖按卡片基础价值比例分摊到分。零成本物品不计算百分比，旧存档中未记录成本的库存只显示成交收入；不会用当前估值冒充历史成本。刷新或导入旧成交不会重播收益提示，也不会再次结算。'] },
      { heading: '快速填写我的售价', paragraphs: ['+10% 和 −10% 按输入框里的当前报价调整，四舍五入到整元，最低 ¥1、最高 ¥1,000,000。「推荐售价」按稀有度、系列收藏加成、卡面内容、人气与当前行情计算。评级卡再结合实际分数和评级机构，未评级卡沿用流通品相价，卡包采用参考零售价。推荐价不保证顾客接受。', '这些按钮只填入报价，不消耗体力或议价次数，不会修改货架标价或自动成交；准备好后点击「还个价」。假卡仍冒充真卡报价。寄售同样可以调整售价，推荐价不低于谈妥的寄售基准。'] },
      { heading: '价格和钱包', paragraphs: [`普通买家的钱包不公开。首位收藏家会根据首批上架的真卡给出预算，最高 ${money(openingCollector.walletLimit)}。买家只挑选预算内的商品，整批待购商品按货架标价合计不能超过剩余现金；每张按实际成交全价扣款，寄售同样按全价计算。卖卡给店铺后，客户余款增加。未评级卡统一按流通品相估值，具体瑕疵用于修复与评级，已知假卡仍有仿卡折价。`, '议价付款后会重新检查后续选卡，现金不够的商品不会继续占用库存；没有买得起的商品时，客人说明预算有限并结束选购。卖家的心理底价与买家的出价上限会受到交谈、能力等影响。反复压价会消耗耐心；谈话等级提升可增加议价机会，最多 5 次。耐心耗尽后客户留下最终报价，仍由店长决定是否成交。同一次接待中每张卡只结算一次。'], note: '卖家和寄售客户可以在空货架时来店；买家缺货时会提醒补货并留在柜台。补货后继续选购，也可以免费请客人下次再来。' },
    ], related: ['psychology', 'reservation', 'owner', 'consignment'],
  },
  {
    id: 'psychology', category: 'counter', title: '人物档案与顾客心理特征',
    summary: '点击顾客或姓名，了解辨假能力、贪婪、耐心与收藏偏好。', keywords: '人物 档案 心理 性格 能力 贪婪 没耐心 收藏家 偏好 溢价',
    sections: [
      { heading: '先看人，再谈价', paragraphs: ['点击柜台的训练家或对话框姓名，打开左侧人物、右侧四项特征的档案。查看免费，不消耗体力，不推进谈价。右上角 × 或 Esc 关闭，回到原来的交易。', '档案打开时暂停接待、离店和员工操作。每位来客的特征、偏好和议价进度随存档保留，查看、刷新或换下一张卡都不会重抽。客人的现金和具体心理价位不公开。'] },
      { heading: '能力与贪婪', paragraphs: ['能力为 1–5 档，越高越容易识别未认证假卡；识破仍受仿制质量影响。贪婪也是 1–5 档，越高，买家愿付上限越低、卖家和寄售委托人的心理底价越高。', `从贪婪 1 档到 5 档，买家愿付上限的调整依次为 ${buyer.greedAdjustments.map(percent).join('、')}，卖家底价按相反方向调整；交谈、店铺声望和客人能力仍按原规则参与计算。客户不会因为收藏偏好或反复还价而突破自己的随身现金。`] },
      { heading: '没耐心', paragraphs: ['急性子每张卡最多承受两次不合心理价位的报价，第二次后给出最终报价。普通客人按店长谈话等级获得 3–5 次机会。档案显示当前张剩余的拒价次数，耗尽时显示最终报价等待决定。', `自有卡售价不能低于顾客当前出价。超过出价 ${negotiation.excessiveRatio} 倍而没谈成时，买家只会小幅让步，最后一轮可能损失溢价。普通轮次保留你输入的价格，只更新客户的还价。耐心耗尽才将客户的最终报价填入输入框，并停止继续还价和交谈。不会自动成交或跳卡，你可以接受最终价、跳过这一张或送走整位客人。本次接待内收起谈价窗口再打开会保留报价，日中读档会回到上次日结。接受后才转移资金与卡牌。有下一张时，清空旧报价与耐心计数，人物特征保持相同。`] },
      { heading: '收藏家：遇到就是赚到', paragraphs: [`前两站约 40% 的新买家带有指定宝可梦偏好，商场起逐站增至 50%–70%，会优先挑选货架上买得起的心头好；该宝可梦单卡的正常愿付上限再乘 ${COLLECTOR_PREMIUM}，仍取剩余现金作为硬上限。档案会标记当前卡是否命中偏好，报价仍由店长决定。`, '支持日文、英文和中文宝可梦名，不会把只在标题中提及宝可梦的物品当作对应单卡。卡包没有收藏溢价；收藏家的辨假能力照常生效。'] },
    ], related: ['trade', 'authenticity', 'owner'],
  },
  {
    id: 'reservation', category: 'counter', title: '货架与两处柜台的库存预留',
    summary: '客人到柜台才挑卡，同一张实体卡不会重复出售。', keywords: '先后 顺序 收银员 重复 失效 卡住 上架 下架 缺货 售罄',
    sections: [
      { heading: '先到先选，整批预留', paragraphs: ['排队的新买家不提前绑定全天库存；到柜台时才从当前在售、未预留的商品中选卡。摆上桌的整批未处理商品会预留给该客户。单卡按实体实例预留，同款卡包按实际件数预留。', '店长与收银员共用库存预留：后到客户只能选剩余商品。全部商品暂时被另一柜台预留时先等候；真正售罄时会提醒店主打开货架补货，保留当前客人身份与钱包。补货并关窗后重新选卡，不会把失效商品继续摆上桌。也可选择暂不补货，请客人下次再来，不扣资金或声望。'] },
      { heading: '什么时候释放？', paragraphs: ['每张成交才扣库存和钱包并入账。跳过、交易失败或送客，会释放对应商品或剩余整批的预留。待结账的货架商品不能下架。', '收银员转交已选卡客户时，保留原卡牌、报价、余款和谈价进度，并优先交给店长。旧存档的重复或失效清单按当前库存校准，已成交记录不会重复结算。'] },
    ], related: ['trade', 'staff', 'collection'],
  },
  {
    id: 'consignment', category: 'counter', title: '寄售：替客人卖卡',
    summary: '不垫款接下高价委托，谈低基准、加价转售，差价加佣金都归店铺。', keywords: '委托 合同 佣金 差价 基准 黑心钱 议价 到期 取消 归还',
    sections: [
      { heading: '先谈基准，再赚差价', paragraphs: [`来访寄售优先挑选卡池中估值 ${money(visitors.consignmentThreshold)} 以上的卡；没有高价卡时挑池内最高价的 ${percent(visitors.consignmentFallbackShare)} 以上，不凭空加价。客户提出寄售基准后，可以聊收藏、压低基准再签约；报价太低会消耗耐心，耗尽后只留最终基准价。签约不垫款，零现金也能接下高价委托，每张按卡片尺寸占用货架空间。`, '签约后可在货架调整标价，也可与买家交谈后加价出售。实际售价不能低于谈妥的寄售基准，客人仍只会在自己预算与愿付范围内成交。'] },
      { heading: '这笔黑心钱怎么算？', paragraphs: [`店铺所得 = 实际售价 − 寄售基准价 + 基准价 × ${percent(CONSIGNMENT_COMMISSION)}。佣金四舍五入到整元，始终按基准价算；委托人收到基准价扣除佣金后的金额。`, `例如按 ¥1,000 接下寄售，谈到 ¥1,200 卖出：店铺赚 ${money(consignmentExample.spread)} 差价 + ${money(consignmentExample.commission)} 佣金 = ${money(consignmentExample.shopIncome)}，委托人收到 ${money(consignmentExample.ownerPayout)}。现金、营业额、经验只增加店铺这 ${money(consignmentExample.shopIncome)}，买家扣款仍为 ¥1,200。柜台与改价窗口可以预览分账，账本记录成交详情。旧存档的原寄售价会固定为基准，之后调价不会改变委托人所得。`] },
      { heading: '所有权与期限', paragraphs: ['寄售卡不属于店铺，不计入总资产，不能修复或送评。取消或到期后归还客户，不进入自有收藏。合约在接受后第 3 天结束时到期，到期当天仍可出售。'], note: '寄售同样受柜台库存预留约束；已有客户待结账时不能取消下架。' },
    ], related: ['trade', 'finance', 'reservation'],
  },
  {
    id: 'authenticity', category: 'counter', title: '真假卡与店铺声望',
    summary: '识破来访卖家的假卡后，可低价收下或报警增加声望。', keywords: '假卡 真卡 鉴定 辨伪 存疑 伪装 制假 识破 信誉 报警 警察 对质 服软',
    sections: [
      { heading: '卡牌从哪里来？', paragraphs: ['卡包开出的卡都是真卡。闭店拍卖和 10 分福袋也提供真卡。来访卖家可能出售假卡。未鉴定与存疑都是信息状态，不能直接当作真卡。'] },
      { heading: '如何识别？', paragraphs: [`先满足卡牌稀有度的最低鉴定等级：C、U、R、K 为 Lv.1，RR、RRR 和 AR 为 Lv.2，SR 为 Lv.3，SAR 为 Lv.4，UR、MUR 为 Lv.5。可以出手后，能力达到仿制等级才能识破，否则记录为存疑。假卡仿制等级为 1–3，同一鉴定等级不能对同一张卡重复刷结果。Lv.3 可招募鉴定师，初始能力 Lv.2，每日最多 ${APPRAISER_MAX_STAMINA/APPRAISAL_COST} 次；熟练后可识别更难的卡。`] },
      { heading: '当面指出假卡', steps: ['当前来访卖家的卡被店长或鉴定师确认是假卡后，点击「这张卡是假卡」。未鉴定、存疑、真卡和寄售委托不能进入此分支。', `卖家认怂后重新报价，最高为真卡当前估值的 ${percent(counterfeit.surrenderRate)}，也不会高于原要价。价格向下取整，折算不足 ¥1 时可免费收下；刷新不会重新报价。`, '选择收下：只结算当前卡，不消耗体力，体力耗尽也可成交，仍按已知假卡入库，之后可继续看这位卖家的其他卡。', `选择报警：不收费、不耗体力，声望增加 ${REPORT_REPUTATION_GAIN} 点，最高 100。警察带走卖家及全部未成交卡，结束该卖家本次剩余交易；此前已买的卡与付款保留。`], note: '指出假卡本身不增加声望。报警只结算一次，员工遇到已识破的卖家假卡会留给店长决定，不会自动收下。' },
      { heading: '出售的代价', paragraphs: ['作为奸商店长，售卡统一按正常报价交易，没有主动披露仿卡身份的选项；低价也不能绕过客户辨伪。任何假卡售出都扣 5 声望，包括漏检认证卡。未认证假卡在成交前被客户识破时，交易取消、没有收入，并扣 18 声望。该卡随即停售，在出售柜可退还寄售卡或收回自有卡。自有假卡重新上架前需确认风险。声望会影响之后营业日的来客数量。', `Lv.5 制假员只能改变游戏中的伪装状态，不会改变卡牌真实来源。普通假卡送评识别率为 ${percent(detection.counterfeit)}，伪装后仍有 ${percent(detection.forged)}；识破时评级费和卡牌一起没收。少量漏检认证卡可按评级卡流通，客户不再识破，出售仍扣声望。`], note: '真假、伪装与识别概率均为虚构游戏机制。' },
    ], related: ['owner', 'staff', 'grading'],
  },
  {
    id: 'pack-route', category: 'packs', title: '电话订货与同行清货',
    summary: '七档日版路线，从日常补充包到高价经典包。', keywords: '进货 补货 价格 成本 零售 许可 林经理 同行 供货商 电话 额度 老盒 系列 伊布 太晶',
    sections: [
      { heading: '同行清货', paragraphs: [`第 ${peer.firstDay} 天起，每天有 ${percent(peer.visitChance)} 的机会遇到同行上门。现货包含老盒和特价货，每款限量 1–${peer.maxBoxes} 盒，按官方进货价的 ${peer.minPricePercent}%–${peer.maxPricePercent}% 出售。整批一次买下再打${PEER_BULK_DISCOUNT}折，单买后不再享受整批折扣。`, '买下的现货可以立即拆，不占官方订货额度，也不会解锁对应系列的长期订货权限。'] },
      { heading: '官方供货', paragraphs: ['首日结束接待时收下林经理的名片，在「开包」里选系列，点「电话订货」。今天预付，明早到货。起初每天可订 1 盒，所有系列共用额度，每天重置。', '每次付费升级多订 1 盒，并开放下一档系列。升级不赠送卡包，也不增加营业额或经验。'], table: { headers: ['系列', '每包进货', '参考零售', '解锁费', '张数'], rows: CURATED_PACKS.map(pack => [`${pack.name} · ${pack.id}`, money(pack.cost), money(pack.retail), pack.unlockCost ? money(pack.unlockCost) : '免费', `${pack.size} 张`]) } },
      { heading: '参考价格的边界', paragraphs: ['卡包价格参考日版发行价和可核实的老包市场快照；进货成本与解锁费为游戏参数。发行价不等于当前现货价，海外报价不等于国内成交价。当前仅日版可以进货和开包。'], note: '完整图鉴中的其他日文系列可供浏览，不代表都已开放进货。旧存档保留已有日版封包开包许可；繁中封包只能查看或出售。' },
    ], related: ['opening', 'support', 'finance'],
  },
  {
    id: 'opening', category: 'packs', title: '开包流程与稀有度爆率',
    summary: '每盒 20 包，稀有卡有独立的抽取位置。', keywords: '抽卡 概率 爆率 保底 重复 RR SAR UR 单开 逐包 一键开盒 翻牌 光效',
    sections: [
      { heading: '怎样开包？', paragraphs: ['点击「打开一盒」，消耗当前系列的 20 包库存，每包 10 张。开盒后可以逐包拆开。店铺达到 Lv.3 后，可用「一键开启全部」拆完当前这一盒，不会动用下一盒库存。旧日文库存不足一盒时可按原规格单开。', '每包最后一张是独立稀有位，从双稀有及以上现有档位抽取；其余是普通位。卡池缺档时跳过并重新归一化；没有双稀有及以上时，稀有位退到当前最高可用档。允许抽到重复卡，不保证高价卡。'] },
      { heading: '普通位基础权重', table: { headers: ['游戏档位', '稀有度示例', '基础权重'], rows: PULL_TIERS.map(tier => [tier.label, tier.codes, `${tier.weight / 100}%`]) }, note: '这些是全部档位齐全时的基础权重。稀有位只在双稀有及以上档位重新分配；当前系列的实际概率，请点开包页的「稀有度爆率」。来源缺少稀有度时按编号或卡名归档，不改写原资料。游戏爆率不等于官方封入率。' },
      { heading: '怎样翻开发光的卡？', paragraphs: ['普通卡依次自动翻开。特别珍藏（SAR、HR）与金卡（UR、MUR）会保留发光的卡背。把鼠标移到卡背上即可翻开，也可以点击，或用 Tab 选中后按 Enter 或空格。翻开后再点卡面可鉴赏。', '开盒时整盒真卡已一次入册。提前关闭展示也能到卡册查看全部卡牌。每日结算时保存进度，读档后重开同一盒的抽卡结果由存档种子决定。'] },
    ], related: ['treasure', 'support', 'collection'],
  },
  {
    id: 'treasure', category: 'packs', title: '宝藏包：整包高稀有',
    summary: `每包独立 ${TREASURE_PACK_CHANCE * 100}% 判定，整盒逐包计算。`, keywords: '欧气 特效 金卡 SAR 神包 概率',
    sections: [
      { heading: '触发与奖池', paragraphs: [`每包先以 ${TREASURE_PACK_CHANCE * 100}% 独立概率判定宝藏包。命中后整包只从插画／闪卡、高稀有、特别珍藏、金卡四档抽取，沿用 300／130／60／10 权重，在现有档位间重新归一化。没有这些档位时不会触发。`, '每盒有 20 次独立判定，逐包拆和一键开盒的概率相同。宝藏包允许重复卡，不保证特定卡或售出金额。'] },
      { heading: '揭晓和结算', paragraphs: ['宝藏包拆开后出现专属金色星光，结果页显示所属包次，高稀有卡有扫光效果。卡数、库存消耗、单卡估值与真卡来源均沿用普通流程，不额外赠送现金或抬高卡价。'] },
    ], related: ['opening', 'support', 'pack-route'],
  },
  {
    id: 'support', category: 'packs', title: '新手开包扶持与周转金',
    summary: `前 ${STARTER_SUPPORT_LIMIT} 次开包，首档基础卡值不足 ${supportFloor} 时补差额。`, keywords: '补贴 保本 亏损 破产 新手保护 现金 太晶庆典',
    sections: [
      { heading: '谁能拿到补贴？', paragraphs: [`只在全存档前 ${STARTER_SUPPORT_LIMIT} 次开包中，对 ${starterPack.name}（${starterPack.id}）生效。每包基础卡值不足 ${supportFloor} 时，差额以现金发放。初始免费库存也适用，五包连开逐包结算。`, `补贴 = max(0，${supportFloor} − 本包基础卡值总和)。基础卡值使用单卡原始参考值，不加临时市场事件。补贴单独记入账本，不增加营业额或经验。`] },
      { heading: '次数与风险', paragraphs: [`其他系列也消耗这 ${STARTER_SUPPORT_LIMIT} 次开包机会，但没有补贴。剩余次数随每日结算写入存档。卡值不是实际售卡回款，补贴也不承诺开包保本。`, `首档每包进货 ${money(starterPack.cost)}、参考零售 ${money(starterPack.retail)}。可以通过零售卡包周转，再决定拆多少包。进货后现金低于建议 ${money(SUGGESTED_CASH_RESERVE)} 时会提醒。`] },
    ], related: ['first-day', 'pack-route', 'finance'],
  },
  {
    id: 'collection', category: 'packs', title: '收藏、筛选与高清鉴赏',
    summary: '在柜台打开收藏册，在独立货架中整理出售的卡与卡包。', keywords: '库存 排序 中文 翻译 图片 卡背 3D 放大镜 图鉴 货架 卡柜 上架 补货',
    sections: [
      { heading: '整理你的卡牌', paragraphs: ['柜台点击「查看收藏册」，切换单卡收藏和评级收藏。可搜索卡名，按稀有度、评级、真伪等条件筛选并排序。日版卡名附简体中文备注。单卡可以上架、查看详情、检查品相；上架后的自有卡仍计入资产。', '单卡条目下方展示价格缩略线，点击价格走势可查看每日参考价和正在生效的行情事件。不同实体卡保留各自品相与历史。'] },
      { heading: '上架与理货', paragraphs: ['在「店内货架」选择单卡或评级卡，点「上架」直接按卡下方的推荐价出售。点击主柜台出售柜的「理货」可以改价或下架。顾客已预留的卡牌不能改价或下架。', '在「开包」选择已解锁的系列，点击「电话订货」预订次日到货的卡盒。解锁「自动理货」后可在货架设置自动补货和定价。'] },
      { heading: '高清与像素世界', paragraphs: ['店铺和人物采用像素风，卡牌鉴赏保留高清原图。在同一张卡上移动放大镜、拖动旋转或翻面，镜内同步显示实际视角、卡边和瑕疵。用滚轮可调倍率，镜片能移至四角。卡背是通用参考图，瑕疵是游戏数据，并非某张实物卡的扫描。'] },
    ], related: ['inspection', 'market', 'sources'],
  },
  {
    id: 'owner', category: 'staff', title: '鉴赏、谈话与体力',
    summary: '技能独立成长。技能册记录当前等级、经验和下一级门槛。', keywords: '技能 等级 经验 体力 声望',
    sections: [
      { heading: '体力消耗', table: { headers: ['操作', '体力规则'], rows: [['提出报价', '消耗 6 点'], ['店长鉴赏', `消耗 ${APPRAISAL_COST} 点`], ['接受成交、交谈、检查卡图', '不消耗'], ['进入下一营业日', '重置至 100 点']] }, note: '营业中无法补充体力。员工自动处理不消耗店主体力；无效输入、资金不足的操作不会付款或消耗体力。' },
      { heading: '技能成长', paragraphs: [`店长经验的等级门槛为 ${SKILL_THRESHOLDS.join('、')}。首次成功鉴定一张卡增加 8 经验；曾存疑的卡可在能力提升后复核，增加 2 经验。更高鉴赏能力可以识破更高等级假卡。`, '交谈和有效交易操作培养谈话能力，改善价格协商空间与可议价次数。声望单独计算，会影响之后营业日的客户数量。'] },
    ], related: ['authenticity', 'trade', 'staff'],
  },
  {
    id: 'staff', category: 'staff', title: '五类员工与每日工作',
    summary: '导购、收银员、鉴定师、修复员与制假员各司其职。', keywords: '雇佣 招聘 招募 工资 薪水 停工 次数 自动 门槛 补货 定价 理货',
    sections: [
      { heading: '岗位与费用', table: { headers: ['岗位', '开放等级', '招募费', '日薪'], rows: STAFF_ROLES.map(role => [role.label, `Lv.${role.level}`, money(role.hireFee), money(role.wage)]) } },
      { heading: '各自能做什么？', steps: STAFF_ROLES.map(role => `${role.label}：${role.description}`) },
      { heading: '付薪与次数', paragraphs: ['每个岗位限一人。招募时支付招募费与当天工资，新营业日按工资支付；资金不足则停工，补付当天工资可以恢复。解雇不退费，当天重新招聘不会重置已用次数。', '收银员默认处理低于 ¥300 的商品，门槛可以调整。达到或超过门槛转交店长，寄售签约由店长确认。收银员在独立柜台处理低价零售，与店长共用库存预留。', `交易时由店长选择鉴定人员。鉴定师起始 Lv.2，每日 ${APPRAISER_MAX_STAMINA} 体力，每次鉴定消耗 ${APPRAISAL_COST} 点自己的体力。修复员每日 3 次，材料费另付。制假员每日 2 次、每次 ¥200，仅修改自有假卡的游戏伪装状态，不改变真实来源或品相。`] },
      { heading: '店长与员工的熟练度', paragraphs: ['店长亲自验卡提升鉴定，聊天、议价和成交提升交易。每位客人首笔成交提升魅力，魅力等级会影响次日来客。员工处理本职工作每次获得 12 点熟练度，自动工作单独累计。', '修复业务开放后可选择店长亲修，每次增加 4 点修复熟练度。店长和修复员分别计算每日次数，店长从每日 1 次起步，技能 Lv.3 增至 2 次。', '伪装业务开放后，店长可以亲自处理自有、已识别的假卡。每次 ¥200，增加 4 点伪装熟练度，等级提高后游戏内伪装质量提升。操作不改变卡牌的真实来源。'] },
      { heading: 'Lv.4：让收银员理货', paragraphs: ['达到 Lv.4 且收银员今日工资已付，可在货架的「店员理货」或收银员设置中分别开启自动补货、自动设置价格；默认都关闭。默认目标是在售单卡 4 张、每个系列卡包总数 5 包，目标可以调整。', '补货只从现有库存搬入卡柜，不自动花钱进货或开包。只自动上架、定价已确认真实、未评级且低于收银员门槛的卡；评级卡、高价卡、未鉴定卡与假卡由店长处理。卡包按同系列全部在架堆栈的合计数量补充。', '自动定价使用当前店内估值，跳过顾客已预留商品和寄售合约。库存不足或货柜已满时停止补充；窗口打开、暂停迎客、浏览器在后台或工资未付时不工作。设置随存档保存。'] },
    ], related: ['reservation', 'restoration', 'authenticity'],
  },
  {
    id: 'inspection', category: 'grading', title: '可见瑕疵与品相检查',
    summary: '用放大镜检查正反面，查看已发现的瑕疵和店主估分。', keywords: '白点 磨损 刮痕 污点 压痕 放大镜 四角 3D 旋转 背面 估分',
    sections: [
      { heading: '如何检查？', steps: ['打开卡牌详情，直接移动放大镜查看，按住拖动旋转；方向键可旋转，空格翻面，Home 重置。', '移动鼠标或按 Shift 加方向键将镜片移向卡边与四角，滚轮可调整倍率。', '扫到的瑕疵会写进这张卡的记录。检查完按 × 或 Esc 回到原交易。'] },
      { heading: '店主估分怎么看？', paragraphs: ['每张卡入库时就有自己的品相。边角磨损、边缘白点、表面刮痕、污点和压痕都会影响判断。店主和顾客各自根据看到的瑕疵估分，漏掉瑕疵就可能高估品相。', '更换评级机构不会改变店主估分。正式评级会考虑正反面的全部瑕疵。修复可能改善磨损，也可能新增损伤。'], note: '卡背为版本对应的通用参考图，3D 厚度和可见瑕疵均为游戏模拟，不是实物扫描或真实机构鉴定。' },
    ], related: ['restoration', 'grading', 'collection'],
  },
  {
    id: 'restoration', category: 'grading', title: '修复：可能改善，也可能损伤',
    summary: 'Lv.4 修复员每日 3 次，每张卡最多尝试 3 次。', keywords: '维修 提升 降低 评级 材料费 拒评 风险',
    sections: [
      { heading: '条件与费用', paragraphs: [`达到 Lv.4 可由店长亲修或委托在岗修复员处理自有未评级瑕疵卡。店长每日 1 次起步，修复员每日 3 次。每张卡最多尝试 3 次，材料费依次为 ${repairFees}。寄售卡不允许修复。`] },
      { heading: '修复员的起始成功率', paragraphs: [`店长初始改善率 ${owner.improvePercent}%、无变化 ${unchangedPercent}%、新增压痕 ${100-unchangedPercent-owner.improvePercent}%。熟练后工作台会显示该操作员的实际概率。`], table: { headers: ['概率', '结果'], rows: [[`${staff.improvePercent}%`, '改善扣分最重的瑕疵；轻微瑕疵会移除'], [`${unchangedPercent}%`, '品相不变，仍收费并留下记录'], [`${100-unchangedPercent-staff.improvePercent}%`, '正面新增严重压痕，可能降低评级']] }, note: '瑕疵改善不保证跨过评级分数门槛。每次尝试都留下永久修复历史，无效和损伤也会增加送评风险。' },
      { heading: '送评时的修复审查', paragraphs: [`机构按自身游戏审查概率判断修复痕迹。${repairRisk}修复真卡被拒评时退回卡牌，评级费不退；假卡按假卡审查规则处理。`] },
    ], related: ['grading', 'inspection', 'staff'],
  },
  {
    id: 'grading', category: 'grading', title: '评级机构、费用与拒评风险',
    summary: 'Lv.3 且营业额 ¥3,000 起送评，最多同时 3 张。', keywords: 'PSA BGS CCIC PCG CGC 10分 分数 认证 没收 返回 天数 补差 领取 快评 慢评',
    sections: [
      { heading: '委托与机构', paragraphs: [`店铺达到 Lv.3 且累计营业额达到 ¥3,000 后可送评自有卡，最多同时委托 3 张。送评时预付基础费，慢评 ${grading.postage.slow.days} 个营业日，快评 ${grading.postage.fast.days} 个营业日。低分不退费。`], table: {
        headers: ['机构', '等级', '慢评基础费', '快评基础费', '首次修复识别率'],
        rows: AGENCIES.map(agency => [agency.id, `Lv.${agency.level}`, money(agency.fee), money(postalRate(agency.id,'fast').fee), percent(agency.detection)]),
      } },
      { heading: '返件补差', paragraphs: [`CCIC 和 PCG 固定收费。其他机构按返件时的评级基础参考价分档，超过 ${money(GRADING_TIERS[0].limit)} 才需补差。临时行情不影响补差。慢评和快评的补差相同。`, '无需补差的卡自动入册。现金不足时可以稍后回评级窗口补款领卡。待领卡继续占用委托名额，补差金额保持不变。'], table: {
        headers: ['机构', ...GRADING_TIERS.slice(1).map((tier,i) => feeBand(tier.limit, GRADING_TIERS[i].limit))],
        rows: AGENCIES.filter(a=>a.id!=='CCIC' && a.id!=='PCG').map(a=>[a.id,...GRADING_TIERS.slice(1).map(tier=>money(gradingSurcharge(a.id,tier.limit)))]),
      }, note: `表内为额外支付的差额，按从左到右第一个符合的档位计算。裸价 ¥500 的卡慢评获 PSA 10 分，参考价 ${money(psaExample)}，已付 ${money(postalRate('PSA').fee)}，领卡时再付 ${money(gradingSurcharge('PSA',psaExample))}。` },
      { heading: '手动送评', paragraphs: ['移动放大镜检查正反面，滚轮调节倍率。送评按钮会按已发现的瑕疵显示所选机构的预估分数范围。漏检可能让实评分低于预估下限。第一次有漏检的手动送评卡评级成功后，返件时会标出全部瑕疵，点击可查看位置。'] },
      { heading: '品相评级仪', paragraphs: [`店铺 Lv.${GRADING_INSTRUMENT.level} 起可在评级处花 ${money(GRADING_INSTRUMENT.price)} 一次购置评级仪。自动送评按钮按完整品相预估分数范围，无需手动检查。每次送评仍占用一个委托名额，按机构收费、等待返件和审查真伪。`] },
      { heading: '机构怎样打分？', paragraphs: ['通过审查的无瑕卡一定得 10 分。有瑕疵时，机构根据完整品相确定分数范围。若有两个可能的分数，瑕疵越少、越轻，就越容易拿到高分。分数在付费送评时确定，返件时公布。', gradingExamples] },
      { heading: '修复卡的审查', paragraphs: [`未修复的真卡没有修复拒评风险。${repairRisk}修复真卡拒评退卡，评级费不退。`] },
      { heading: '假卡的审查', paragraphs: [`普通假卡识别率 ${percent(detection.counterfeit)}，游戏内伪装后仍为 ${percent(detection.forged)}。识破时卡与评级费均没收。少量漏检通过的卡会被视为认证评级卡，客户不再识破，但任何假卡售出仍扣 5 声望。`], note: '机构顺序、费用、等待时间、识别率与评分公式均为游戏参数。评级卡价格见「随机行情与单卡价格」。' },
    ], related: ['inspection', 'restoration', 'authenticity'],
  },
  {
    id: 'auction', category: 'world', title: '闭店拍卖：和对手竞价',
    summary: 'Lv.2 开放，夜间可选择参加当天的真卡拍卖。', keywords: '竞拍 竞价 博弈 对手 预算 拍卖会 落槌 退出',
    sections: [
      { heading: '开放条件与拍品', paragraphs: ['达到 Lv.2，打烊后可在「小店后街」选择当晚的拍卖活动。确认入场、领取 08 号牌，点击拉开仓门，卷帘门升起后公开展示 3–6 张真卡。可逐张检查高清品相和估值，也可从「查看拍品」翻阅完整清单。'] },
      { heading: '现场举牌', paragraphs: ['点击「举牌出价」后，先显示你的号牌与叫价，再由愿意跟价的对手举牌回应；演出期间不能重复出价，无人跟价则落槌成交。可以放下号牌退拍。离开再返回场景会继续当前进度。日中读档从上一次日结开始重玩。'] },
      { heading: '怎样竞价？', paragraphs: [`起拍约为卡牌参考总价的 ${percent(warehouse.openingShare)}，每步约为 ${percent(warehouse.incrementShare)}。三位对手分别拥有固定预算，约为参考总价的 ${percent(warehouse.budget.base)}–${percent(warehouse.budget.base+warehouse.budget.spread)}。每次玩家加一个步长，有能力的对手可能再跟一个步长；无人跟价时玩家胜出。`, '只有获胜才一次扣除落槌价并入库全部卡。被跟价或主动退出都不扣款；退出后当天不能重入。对手预算与拍品由存档种子生成。'], note: '先判断自己愿意支付的总价，再出价。真实卡牌来源不等于拍卖一定划算。' },
    ], related: ['weekly-auction', 'blind-box', 'day', 'inspection'],
  },
  {
    id: 'weekly-auction', category: 'world', title: '每周主题拍卖：送拍自己的卡',
    summary: '每第 7 天开场，按主题送拍，24 位藏家竞价。', keywords: '主题 专场 每周 周末 送拍 拍卖会 加速 快进 保留价 起拍 流拍 佣金',
    sections: [
      { heading: '每周一个收藏主题', paragraphs: ['Lv.2 开放，第 7、14、21、28 天及之后每隔 7 天举行。主题按插画与高稀有、人气宝可梦、王牌宝可梦、高分评级卡依次循环，界面显示本周具体要求。早报预告日期和征集条件，当天接待完两处柜台全部来客后可以开场。'] },
      { heading: '提前送拍与撤回', paragraphs: [`本周任意营业日都可以在后街「主题拍卖」挑选自己的卡，每场最多 3 张。卡必须满足主题，且已确认真实或已通过认证；寄售、在架、待评卡不能送拍。保留价为你愿意接受的最低成交价，建议从当前游戏估值的 ${percent(weekly.suggestedReserveShare)} 起拍；设置过高可能流拍。`, '送拍后卡从可操作收藏中预留，仍计入总资产。开场前免费撤回，卡的品相、实际成本和认证记录保留；开场后不能撤拍。'] },
      { heading: '举牌竞价与加速', paragraphs: [`现场有 24 位藏家，各自对每件拍品的兴趣和愿付上限在开场时固定。他们轮流举牌竞争，不显示心理预算。每次加价约为冻结估值的 ${percent(weekly.incrementShare)}，最低 ¥1；无人继续举牌时，经过两次询价后落槌。`, '可在 1×、3×、8×间切换，或暂停／继续。速度只改变竞价播放间隔，不改变预算、出价顺序、成交概率或结算。离开场景、查看卡片或切到后台时暂停竞价；本次游戏重新入场可以续拍。'] },
      { heading: '成交、佣金与流拍', paragraphs: [`成交按落槌价收款，拍卖行扣 ${percent(weekly.commission)} 佣金、向上取整，剩余金额立即到账。账本分别记录成交收入和佣金，日结计入拍卖当天。流拍退回同一张卡，不收任何费用；每张拍品单独结算，不重复付款或发卡。`, '如果未开场就结束拍卖日，全部送拍卡自动退回。已开场后打烊会按同一组固定出价完成剩余拍卖，随后显示打烊统计。错过的场次不补开，下一周有新主题。'] },
    ], related: ['auction', 'collection', 'finance', 'day'],
  },
  {
    id: 'blind-box', category: 'world', title: '10 分福袋与剩余奖池',
    summary: '每家机构各有 100 袋，卡牌不重复。抽完 4 份大奖后可免费提醒补货。', keywords: '扭蛋机 摇柄 抽奖 概率 盲抽 奖品 奖等 估值 剩余 补货 评级机构 抽奖记录',
    sections: [
      { heading: '机构奖池', paragraphs: ['打烊后去后街，选择一家机构。每袋一张 10 分真卡，随时切换机构，各池进度独立保留。每次从剩余卡中等概率抽一张，抽出的卡不放回。'] },
      { heading: '七个奖等', paragraphs: ['奖等按本机构的满分估值划分。一等奖 1 张、二等奖 3 张，这 4 张都是大奖。三至七等奖依次有 6、10、16、24、40 张。橱窗标注本批各档的初始估值范围，抽取后只更新余量。'] },
      { heading: '拆福袋与查记录', paragraphs: ['点击扭蛋机摇柄购买一袋。黑色福袋滑出后，沿顶部虚线撕开，也可点「拆开福袋」。抽奖记录保留这家机构最近 100 次抽奖，补货后仍可查看。'] },
      { heading: '单袋定价', paragraphs: [`全池平均估值除以目标回收率 ${percent(BLIND_RETURN_RATE)}，再向上取整至 ${money(blindPool.priceStep)} 的整数倍。回收率按估值计算，实际售出金额会随行情变化。`] },
      { heading: '怎样补货？', paragraphs: ['大奖全部抽出后可免费提醒老板补货，当晚还能继续抽，次日这一家会换上随机生成的 100 袋。全部售罄时自动安排次日补货。'] },
    ], related: ['auction', 'grading', 'finance'],
  },
  {
    id: 'market', category: 'world', title: '随机行情与单卡价格',
    summary: '价格随人气和行情变化，卡圈新闻也会改变生意。', keywords: '涨价 跌价 升值 贬值 价格走势 定价 人气 皮卡丘 失窃 证书 注销 停收 梵高 地区冠军赛 同名 异画 卡组',
    sections: [
      { heading: '地区冠军赛', paragraphs: ['冠军牌表公开后，组牌的选手会抢收战报点名的主力卡。游戏按完整卡名计算涨幅，例如「轰鸣月ex」的普通版和异画版一起涨价，「轰鸣月」不受这条消息影响。', '赛事、选手和赛果均为游戏虚构。现实中即使卡名相同，不同版本的招式也可能不同。'] },
      { heading: '卡圈新闻', paragraphs: ['经济批次停收取材于 2021 年 PSA 暂停多项送评服务。灰毡帽抢购取材于 2023 年梵高博物馆皮卡丘赠卡风波。游戏把这些历史事件改编为随机的收件暂停和皮卡丘行情上涨。', '评级卡失窃是虚构的游戏事件。失窃公告发布后，机构需要时间核实编号。柜台、卡牌鉴赏和评级窗口都可以查询本存档的模拟证书。查询返回当前的登记状态。', '转手的评级卡一旦被注销，买家可能追责。每笔属实的投诉最多扣 8 点店铺声望，次日简报登载处理结果。'] },
      { heading: '稀有度基础价', paragraphs: [`单卡基础定价 = 稀有度基础价 × 系列收藏加成 × 卡面倍率 × 人气倍率。金额四舍五入到整元，最低 ${pricing.minimumPrice} 元。来源缺少稀有度时沿用开包的系列编号／卡名推定规则，不改写来源资料。`], table: { headers: ['档位', '稀有度示例', '基础价'], rows: PULL_TIERS.map(tier => [tier.label,tier.codes,money(RARITY_PRICES[tier.id])]) } },
      { heading: '系列收藏加成', paragraphs: ['从普通卡到金卡都乘所属系列倍率。评级以加成后的未评级价格为准。部分卡池最高为 SR 档，单独设置该档基础价，再乘系列倍率。'], table: { headers: ['系列', 'SR 档基础价', '收藏倍率'], rows: CURATED_PACKS.map(pack=>[pack.name,money(rarityBasePrice(pack.id,'super')),`×${seriesPremium(pack.id)}`]) } },
      { heading: '卡面倍率', paragraphs: ['同系列同档位以单只宝可梦为基准。道具和能量折价，场地和纯人物卡维持基准价。多只宝可梦和人物同框的加成可同时生效。'], table: { headers: ['卡面内容','倍率'], rows: Object.values(SUBJECT_FACTORS).map(f=>[f.label,`×${f.multiplier}`]) } },
      { heading: '人气宝可梦', paragraphs: [`每种人气宝可梦只算一次。最高倍率全额计入，其余各加 ${percent(pricing.additionalStarPremiumShare)} 的溢价。例如超梦为 ×${popularity('超梦')}，梦幻为 ×${popularity('梦幻')}，同框时人气为 ×${popularity('超梦&梦幻')}，再乘双宝可梦倍率。`], table: { headers: ['宝可梦', '人气倍率'], rows: popularityBands.map(multiplier => [POPULAR_POKEMON.filter(pokemon=>pokemon.multiplier===multiplier).map(pokemon=>pokemon.name).join('、'),`×${multiplier}`]) }, note: `例如系列倍率为 1 时，SAR 基础价 ${money(RARITY_PRICES.special)}，伊布 ${sarPrice('伊布')}，皮卡丘 ${sarPrice('皮卡丘')}，喷火龙 ${sarPrice('喷火龙')}。` },
      { heading: '评级卡值多少钱？', paragraphs: [`1 分值同款裸价的 ${Number((gradeMultiplier(1)*100).toFixed(2))}%，9 分等于裸价，1–9 分之间线性递增。9.5 分取裸价与该机构满分价的中点。`, '满分基准价随裸价分段变化。将基准价超过裸价的部分乘以机构溢价系数，再加回裸价，就是该机构的满分价。评级费不影响卡价。下表列出三种裸价对应的满分价。'], table: {
        headers: ['机构', '溢价系数', '裸价 ¥20', '裸价 ¥100', '裸价 ¥500'],
        rows: AGENCIES.map(a=>[a.id,percent(GEM_PREMIUM[a.id]),...[20,100,500].map(raw=>money(perfectGradeValue(raw,a.id)))]),
      } },
      { heading: '每日事件', paragraphs: [`每日行情按宝可梦或稀有度生效。上涨幅度 ${marketChange(market.rising)}，下跌 ${marketChange(market.falling)}，持续 2–4 个营业日。`, '每 6 天的前两天还有一条卡圈专题。例如「151 再版」会压低宝可梦 151 系列的单卡价，「评级套卡榜」会推高已评级卡的需求。早报和单卡价格走势都会列出新闻、涨跌幅与到期日。', `多事件倍率相乘，合计限制在 ${market.minimumMultiplier}–${market.maximumMultiplier} 倍，不逐日复利。事件到期后去除对应影响，基础价格不变。参考价影响建议定价与客户购买意愿，未开启员工自动定价时，已经上架的售价保持原值。`], note: '店内涨跌事件是游戏行情，不代表现实市场消息。' },
    ], related: ['finance', 'collection', 'sources'],
  },
  {
    id: 'sources', category: 'world', title: '卡图、资料来源与开发灵感',
    summary: '真实日版卡图、按需本地缓存，以及模拟数据的边界。', keywords: '版权 API 图片 无法载入 缓存 本地 下载 TCGdex 当铺人生 TCG模拟器',
    sections: [
      { heading: '日版卡牌资料', paragraphs: ['当前提供日文卡池与来源系列目录，按系列读取，卡名附简体中文备注。主要来自 TCGdex、日文官方卡库及核实的日版目录。部分系列和秘密卡缺资料或卡图，不代表完整收录历史上所有 PTCG 卡牌。伊布英雄使用日版印刷编号匹配日文卡图，部分名称沿用来源英文名。', '旧存档的繁中单卡和封包保留查看与出售，不能继续进货或开包。通用卡背、品相、3D、抽取概率和评级结果均为游戏模拟或参考。'], links: [{ label: '日文官方卡牌库', href: 'https://www.pokemon-card.com/card-search/' }, { label: 'TCGdex', href: 'https://tcgdex.dev/' }, { label: 'TCGplayer 日版目录', href: 'https://tcgcsv.com/tcgplayer/85/23637/products' }] },
      { heading: '卡图为什么有时加载失败？', paragraphs: ['图片优先读取运行服务的本地磁盘缓存，没有副本时才从来源下载，下载成功后保存并复用。列表用缩略图，鉴赏用高清图，缓存独立于浏览器存档。', '首次下载失败、尚无本地副本的图片仍需等待来源恢复。本机运行时缓存在项目目录，部署后保存在服务器；不是预先下载全部卡库，也不是完全离线游戏。'] },
      { heading: '开发灵感与版权', paragraphs: ['经营、进货与开包循环参考《TCG 模拟器》，柜台接客、议价与拍卖博弈参考《当铺人生》《当铺人生 2》《深空当铺：可能是偷的》，卡圈新闻取材于 PTCG 圈内趣事。本作是非官方爱好者模拟器。', '© Pokémon / Nintendo / Creatures / GAME FREAK。卡牌、角色与机构名称等相关权利归各自权利人所有。'] },
    ], related: ['save', 'collection', 'market'],
  },
  {
    id: 'save', category: 'world', title: '自动存档与备份',
    summary: '每日结算写入当前存档，标题页「加载存档」可导出 JSON。', keywords: '保存 导出 丢失 重置 刷新 端口 清除 数据',
    sections: [
      { heading: '保存在哪里？', paragraphs: ['新建存档时生成随机种子，每日结算写入本机存档。加载后从最近一次结算重玩，本日相同操作的开包、福袋与事件结果一致。'] },
      { heading: '给小店留份备份', steps: ['在标题页打开「加载存档」。', '在对应存档上选择「导出」，保存 JSON 文件。', '清除网站数据或重新开始游戏前，先保管好需要的备份。'], note: '游戏存档与服务端卡图缓存相互独立；有图片缓存不代表保存了经营进度。' },
    ], related: ['day', 'sources', 'finance'],
  },
]

/** The handbook grows with the shop instead of advertising unavailable services. */
export function visibleEncyclopediaArticles(state:GameState):EncyclopediaArticle[] {
  const level=unlockLevel(state)
  const minimum:Record<string,number>={staff:2,auction:2,'weekly-auction':2,'blind-box':2,grading:3,restoration:4}
  const blocked=[
    ...(!featureUnlocked(state,'afterHours')?['拍卖','福袋']:[]),
    ...(!featureUnlocked(state,'staff')?['员工','导购','雇佣','招募']:[]),
    ...(!featureUnlocked(state,'cashier')?['收银员','两处柜台']:[]),
    ...(!featureUnlocked(state,'appraiser')?['鉴定师']:[]),
    ...(!featureUnlocked(state,'restoration')?['修复','理货','自动补货','自动定价']:[]),
    ...(!featureUnlocked(state,'forger')?['制假员','伪装']:[]),
    ...(!featureUnlocked(state,'grading')?['评级','送评']:[]),
    ...(level<GRADING_INSTRUMENT.level?['评级仪']:[]),
    ...(level<5?['补差']:[]),
    ...AGENCIES.filter(a=>a.level>level).map(a=>a.id),
  ]
  const unavailable=blocked.length?new RegExp(blocked.join('|')):undefined
  const clean=(text:string)=>text.split(/(?<=[。！？；])/u).filter(s=>!unavailable?.test(s)).join('')
  return ENCYCLOPEDIA_ARTICLES.filter(a=>level>=(minimum[a.id]??1)&&(a.id!=='grading'||featureUnlocked(state,'grading'))).map(a=>{
    let article:EncyclopediaArticle={...a,sections:a.sections.map(s=>({...s}))}
    if(a.id==='levels')article={...article,summary:'销售积累经验，营业前签约搬迁才能升级。',sections:[article.sections[0],{heading:'目前学会的经营本领',steps:UNLOCK_GUIDES.filter(g=>g.level<=level).map(g=>`Lv.${g.level}：${g.title}。`),note:'尚未解锁的工具暂不显示；升级后周叔会在柜台指导。卡包许可仍需独立付费解锁。'}]}
    if(a.id==='reservation'&&!featureUnlocked(state,'cashier'))article.title='货架与柜台的库存预留'
    if(a.id==='blind-box'&&!featureUnlocked(state,'grading')){
      article.summary='每池 100 袋，含 4 份大奖。抽完大奖后可提醒老板补货。'
      article.sections[0]={heading:'有限奖池',paragraphs:['达到 Lv.2 且当日全部客户结束后开放。各家进度独立。每池有同一机构的 100 张封装 10 分真卡，每次随机得到一张未抽出的卡，每张剩余卡的本次概率相等。可以随时查看剩余卡与已抽卡。']}
    }
    if(a.id==='staff'){
      const roles=STAFF_ROLES.filter(r=>r.level<=level)
      article.title='店员招募与每日工作';article.summary='招募当前开放的伙伴，合理安排工资与每日工作。'
      article.sections[0]={...article.sections[0],table:{...article.sections[0].table!,rows:roles.map(r=>[r.label,`Lv.${r.level}`,money(r.hireFee),money(r.wage)])}}
      article.sections[1]={...article.sections[1],steps:roles.map(r=>`${r.label}：${r.role==='cashier'&&level<4?'独立接待低价零售，大额交易由店长处理。':r.description}`)}
    }
    if(a.id==='grading')article.sections=article.sections.map(s=>s.table?{...s,table:{headers:s.table.headers.filter((_,i)=>i<4||featureUnlocked(state,'restoration')),rows:s.table.rows.filter(row=>AGENCIES.some(agency=>agency.id===row[0]&&agency.level<=level)).map(row=>row.filter((_,i)=>i<4||featureUnlocked(state,'restoration')))}}:s)
    article.sections=article.sections.filter(s=>!unavailable?.test(s.heading)).map(s=>({...s,paragraphs:s.paragraphs?.map(clean).filter(Boolean),steps:s.steps?.map(clean).filter(Boolean),note:s.note?clean(s.note):undefined,table:s.table?{...s.table,rows:s.table.rows.filter(row=>!unavailable?.test(row.join(' ')))}:undefined}))
    article.sections=article.sections.filter(s=>s.paragraphs?.length||s.steps?.length||s.note||s.table?.rows.length||s.links?.length)
    return {...article,summary:clean(article.summary),keywords:article.keywords.split(/\s+/).filter(word=>!unavailable?.test(word)).join(' ')}
  })
}
