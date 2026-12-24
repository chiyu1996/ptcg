import { AGENCIES } from '../game/business'
import { featureUnlocked, guidesForLevels } from '../game/unlocks'
import { unlockLevel } from '../game/progression'
import type { GameState } from '../game/types'

export const ENCYCLOPEDIA_CATEGORIES = [
  { id: 'start', label: '经营入门' },
  { id: 'counter', label: '柜台交易' },
  { id: 'packs', label: '开包与收藏' },
  { id: 'owner', label: '店长手册' },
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

const craftTable = {
  headers: ['师傅', '特点'],
  rows: [
    ['普通', '费用较低，处理较快，但效果和风险都不如高级师傅稳定。'],
    ['专业', '费用与等待时间适中，适合处理更重要的卡牌。'],
    ['大师', '处理更稳妥，但费用更高，等待时间也更长。'],
  ],
}

export const ENCYCLOPEDIA_ARTICLES: readonly EncyclopediaArticle[] = [
  {
    id: 'first-day', category: 'start', title: '第一天，怎样经营小店？',
    summary: '先熟悉柜台、卡册与每日结算。', keywords: '新手 初始资金 起步 赚钱 破产 入门',
    sections: [
      { heading: '刚接手的小店', paragraphs: ['新店会获得起步资金和赠送卡包。点桌上的卡包可以开包或订货，打开卡册可以整理收藏、上架出售。「出售柜」支持改价和下架，账本、成就册、店长技能和收卡委托也都有各自的入口。', '随着店铺成长，更多工具和经营功能会陆续开放。按 Esc 或点窗口右上角的 × 可以回到柜台。'] },
      { heading: '推荐的营业顺序', steps: ['先听周叔介绍，再拆开赠送卡包，到卡册挑一张卡上架。', '回柜台逐位接待买家、卖家和寄售客户，每张卡分别议价和结账。', '接待完顾客后收下林经理的名片，准备之后的进货。', '整理库存后打烊，参加当晚活动，再完成每日结算。'] },
      { heading: '给小店留一点余地', paragraphs: ['开包和收藏不保证立刻赚钱。进货、解锁和搬迁都要花现金，最好预留一部分周转资金，避免把钱一次用完。'], note: '每日结算才会保存进度，打烊本身不会存档。' },
    ], related: ['day', 'trade', 'support'],
  },
  {
    id: 'day', category: 'start', title: '营业、暂停与打烊',
    summary: '先读早报再开门，打烊后查看结果并保存。', keywords: '日报 早报 新闻 每日 次日 离线 迎客 暂停 结算 时间 每周 每月 统计',
    sections: [
      { heading: '营业前的每日新闻', paragraphs: ['每个新营业日会先展示早报，汇总当天来客、行情、到期事项和重要来访。点击「开始营业」后客人才会进店；读报时接待暂停。', '每日结算后会先显示营业结果，再进入次日早报。'] },
      { heading: '客人怎样来店？', paragraphs: ['每天会生成一批买家和卖家。店铺声望、店长魅力和当前地点会影响客流。当天已经生成的人物、预算和卡牌不会因刷新而重抽。'] },
      { heading: '什么时候会暂停？', paragraphs: ['打开收藏册、开包或百科等窗口，暂停迎客，或切到其他程序时，接待与自动理货都会暂停。回到游戏并关闭窗口后才会继续，游戏没有离线销售。'] },
      { heading: '打烊以后', paragraphs: ['重要来访尚未处理时不能结束当天。其他情况下，打烊会放弃尚未完成的普通交易。夜间活动结束后回店，选择结束今天，查看结果并保存，之后进入次日。', '店主体力会在新营业日恢复，完工的卡牌回到卡册，过期的委托和寄售也会按规则处理。'], note: '后街活动会随店铺成长开放；完成当晚活动后只能回店结算。' },
    ], related: ['auction', 'owner', 'save'],
  },
  {
    id: 'levels', category: 'start', title: '店铺等级与解锁',
    summary: '沿搬迁路线升级，逐步扩大店铺。', keywords: '升级 现金 搬迁费用 出售柜 容量',
    sections: [
      { heading: '等级如何增长？', paragraphs: ['支付下一站费用并完成搬迁，店铺就会升级。出售柜容量、客流和可用功能都会随新店提升；搬迁只能按路线逐站进行。'], table: { headers: ['店铺阶段', '变化'], rows: [['搬迁后', '展柜、客流和功能随新店提升'], ['卡包系列', '需要单独解锁后才能长期订货']] } },
      { heading: '经营本领', paragraphs: ['店铺成长后会陆续开放新的业务和工具；周叔会在解锁时介绍使用方法。'] },
    ], related: ['journey', 'restoration', 'grading', 'pack-route'],
  },
  {
    id: 'journey', category: 'start', title: '登顶主线：向云端开店',
    summary: '从街角旧铺逐站搬到豪华大厦顶层。', keywords: '主线 通关 登顶 豪华大厦 楼层 店铺 背景 柜台 搬迁 装修 租金',
    sections: [
      { heading: '每一站，都是新的风景', paragraphs: ['点击柜台招牌旁的「店铺搬迁」，或早报里的店铺路线，可以预览每一站的场景和条件。每搬一次店，柜台、窗景和陈列都会发生变化。'] },
      { heading: '拿到新店的钥匙', paragraphs: ['准备好下一站费用后即可签约搬迁，不能跳站或退回旧店。新店会扩大展柜、增加客流并开放更多功能，但房租也会上涨。搬迁费在付款当天记入账本。'] , note: '旧存档会保留原店址、租金和已经获得的功能。' },
      { heading: '抵达顶层以后', paragraphs: ['搬到云端殿堂即完成主线。之后仍可继续经营、收集卡牌，不会重复收取搬迁费用。'] },
    ], related: ['levels', 'resident', 'finance'],
  },
  {
    id: 'resident', category: 'start', title: '周叔：房租与成长指导',
    summary: '周叔会定期收租，并在新功能开放时进行指导。', keywords: '房东 周叔 房租 租金 欠租 补缴 升级 教学 指导 顾先生 借款 利息 破产 还款',
    sections: [
      { heading: '定期收租', paragraphs: ['周叔是小店的房东，也是一位退休店长。他会在收租日等顾客和供货商离开后上门；店铺越大，房租也会越高。'] },
      { heading: '周转金不够怎么办？', paragraphs: ['房租可以暂缓到当天打烊。现金不足时，顾先生会垫付差额并收取较高利息；之后需要按约定还款，长期还不上会进入破产结局。', '破产后存档仍会保留，可以回看经营到最后的状态。'] },
      { heading: '升级后的老店长课堂', paragraphs: ['每次搬店升级后，周叔会介绍新开放的本领，并提示对应手册。已经看过的指导不会重复，尚未开放的功能也不会提前显示。'] },
    ], related: ['levels', 'finance', 'day'],
  },
  {
    id: 'finance', category: 'start', title: '总资产、收益与每日开销',
    summary: '从账本查看资产变化、收支和不同时间范围的统计。', keywords: '利润 财务 账单 钱 收入 费用 经营中心 走势图 统计 结余 每日 每周 每月 游戏统计',
    sections: [
      { heading: '总资产看什么？', paragraphs: ['总资产会把现金、库存、预付货款和自有卡牌价值算进来，再扣除欠付的房租与借款。客户寄售的卡不属于店铺。出售柜标价变化不会立刻变成资产。'] },
      { heading: '收益与开销', paragraphs: ['日结按当天实际现金流展示：收入减去支出。进货、收卡、房租、解锁、拍卖、修复和送评都会影响现金；未卖出的卡升值不会直接成为现金收入。', '寄售成交后，只有店铺获得的差价和佣金属于店铺收入。'] },
      { heading: '统计账册', paragraphs: ['每天结算时会展示营业统计，也可以从账本再次打开。可以按日、周、月和累计查看，点击分类查看每笔流水。未结束的周期只统计到当前日期。', '更早的记录会按类别归档；旧存档缺少的流水会标记为不完整，不会补造历史数据。'] },
      { heading: '单张卡的价格走势', paragraphs: ['收藏册里的单卡可以打开价格走势，查看近期参考价和正在影响它的行情事件。'] },
    ], related: ['market', 'consignment', 'collection'],
  },
  {
    id: 'trade', category: 'counter', title: '一位客人，多张卡，逐张结账',
    summary: '谈价格、逐张结算，每笔成交都会显示实际收益。', keywords: '购买 出售 收购 批量 一键出售 回收 重复卡 预约 委托 求购 收卡 陪验 收录 议价 谈判 报价 钱包 现金 预算 利润 收益 回报率 成本 赚 亏',
    sections: [
      { heading: '先上架，再接待买家', paragraphs: ['打开卡包后，去卡册挑一张卡放进「出售柜」。回柜台点击结算区的卡牌接待买家，可以接受报价、调价或还价。', '出售柜支持批量上架、改价和下架。买家带来多张卡时，仍然逐张报价、逐张成交。'] },
      { heading: '收卡委托怎样提交？', paragraphs: ['在柜台打开「委托」，每天会刷新 0–3 位临时收藏家，每位只收 1 张卡，急单当天打烊截止；本周委托由固定数量的收藏家分别发布，每位也只收 1 张，持续到本周最后一天打烊。', '每张委托单都会显示截止日期。未评级裸卡需要先完成品相检查才能提交，已评级卡已有品相结果可直接提交。提交后卡牌直接寄出，按当前行情加委托溢价计算出的卡款立即以现金结算，不会占用柜台接待。', '收藏家会在次日复核裸卡品相。检查准确可获得声望；漏检导致高估时，会追回多付的差价并扣除声望。现金不足的部分记为委托欠款，在后续入账时优先补扣。'] },
      { heading: '一键出售还是上架？', paragraphs: ['回收商会折价收购卡册中的未评级单卡，每日收购额度随当前店铺变化。可以设置参考价上限，并选择每种是否保留一张。', '已上架、预留、送评或送拍的自有卡不会被回收。真伪未明的卡在出售时可能被识破。好卡可以留着自己定价，或等买家上门。'] },
      { heading: '柜台怎样操作？', steps: ['每位客户会带来一批需求。点击当前卡牌，可以查看报价、估价和卡面。', '成交后才扣款或收款，并转移这一张卡；也可以跳过当前卡。', '处理完这批交易后，客人会自动离店；也可以婉拒或提前送客。', '需要补货时可以直接从收藏册选卡，关窗后继续接待同一位客人。'] },
      { heading: '这一笔赚了多少？', paragraphs: ['卖卡后会出现成交提示。实际利润使用这张卡记录下来的成本计算；收购和寄售签约时不会提前显示利润。', '卡牌成本可能来自收购价、分摊的开包或拍卖成本、福袋价格，以及送评、修复和伪装费用。房租等店铺开销不会分摊到单张卡上。', '旧存档没有记录成本的卡只显示成交收入，不会拿当前估值代替历史成本。'] },
      { heading: '买家会怎样出价？', paragraphs: ['未检验的卡会显示待检查，普通买家会按自己看到的品相报出一个较低价格。翻面并检查正反面后，店主会给出推荐价。', '买家有各自的上限，也会受到喜好、心情和交谈影响。标价过高会降低成交机会，喜欢某张卡的客人则可能愿意多付一些。'] },
      { heading: '调价工具', paragraphs: ['调价按钮只把金额填入报价框，不会直接成交、消耗体力或改动出售柜标价。推荐售价会结合卡牌和当前行情；卡包采用参考零售价。', '假卡仍会伪装成真卡报价。寄售卡可以调整售价，但不能低于已经约定的基准价。'] },
      { heading: '耐心和钱包', paragraphs: ['每位客人的预算有限，但通常不会完全公开。卖出卡牌后，客人的剩余现金会增加；买下收藏后则相应减少。', '反复压低到对方无法接受的价格会消耗耐心。耐心耗尽后，对方会留下最终报价，由你决定接受或放弃。接受报价通常不消耗体力。'], note: '缺货时可以把客人留在柜台，补货后继续交易；也可以请对方下次再来。' },
    ], related: ['psychology', 'reservation', 'owner', 'consignment'],
  },
  {
    id: 'psychology', category: 'counter', title: '人物档案与顾客心理特征',
    summary: '点击顾客或姓名，了解辨假能力、贪婪、耐心与收藏偏好。', keywords: '人物 档案 心理 性格 能力 贪婪 没耐心 收藏家 偏好 溢价',
    sections: [
      { heading: '先看人，再谈价', paragraphs: ['点击柜台人物或对话框姓名，可以查看人物档案。查看档案不会消耗体力，也不会推进谈价；档案打开时接待暂停。', '每位来客的特征、偏好和议价进度会随存档保留。查看或刷新不会重新生成，客人的具体预算和心理价位也不会直接公开。'] },
      { heading: '能力与贪婪', paragraphs: ['辨假能力越高，越容易看出未认证假卡，但仍会受到仿制质量影响。', '越贪婪的买家越不愿意出高价，卖家和寄售委托人也会要得更多。交谈和声望可以改善对方的反应，但不会让他们花掉超过随身现金的钱。'] },
      { heading: '耐心', paragraphs: ['急性子承受不了太多次拒绝，耐心耗尽后会留下最终报价。普通客人的机会则受店长交谈能力影响。', '如果报价离对方心理价位太远，后续让步会变小。报价草稿在本次接待中会保留，也可以跳过当前卡或结束接待。只有点击接受，才会真正转移资金和卡牌。'] },
      { heading: '收藏家', paragraphs: ['更高级的地点会遇到更多有明确偏好的收藏家。他们优先挑选喜欢的宝可梦，并愿意为对应单卡支付更多；偏好也受剩余现金限制。', '卡包没有收藏偏好溢价。收藏家同样会辨认真伪。'] },
    ], related: ['trade', 'authenticity', 'owner'],
  },
  {
    id: 'reservation', category: 'counter', title: '出售柜与柜台的库存预留',
    summary: '客人在柜台挑卡，成交前不会扣库存。', keywords: '先后 顺序 重复 失效 卡住 上架 下架 缺货 售罄',
    sections: [
      { heading: '先到先选，整批预留', paragraphs: ['新买家到柜台后才从当前在售商品中选卡。已经摆上桌但尚未成交的商品会为这位客人预留，同一张实体卡不会被卖给其他人。', '售罄时可以当场从收藏册补货，保留客人身份和预算；也可以请客人下次再来。'] },
      { heading: '什么时候释放？', paragraphs: ['只有成交才扣库存和资金。跳过、取消、送客或补货时，未成交的商品会放回出售柜。待结账的商品不能改价或下架。'] },
      { heading: '自动理货', paragraphs: ['出售柜里的「自动理货」可以分别开启自动补货和自动定价，并调整补货目标与高价保护条件。', '它只整理现有库存，不会自动进货；预留商品和寄售卡不会被自动改价。'] },
    ], related: ['trade', 'owner', 'collection'],
  },
  {
    id: 'consignment', category: 'counter', title: '寄售：替客人卖卡',
    summary: '不垫款接下委托，谈好基准价，赚取差价和佣金。', keywords: '委托 合同 佣金 差价 基准 黑心钱 议价 到期 取消 归还',
    sections: [
      { heading: '先谈基准，再赚差价', paragraphs: ['寄售人通常带来价值较高的卡。先与对方谈好基准价，再把卡放进出售柜；基准价越低，店铺卖出后的空间通常越大，但报价太低会消耗对方耐心。', '签约不需要垫款。信誉和交谈会影响对方是否愿意降低基准价。'] },
      { heading: '成交后怎么分账？', paragraphs: ['店铺获得实际成交价高出基准价的差额，并获得一笔约定佣金。委托人拿回基准价扣除佣金后的部分。', '柜台和改价窗口会显示预计分账。成交后，现金、营业额和经验只按店铺实际所得增加。'] },
      { heading: '所有权与期限', paragraphs: ['寄售卡属于客人，不计入店铺资产，也不能修复或送评。合约到期仍未售出时会退回客人。'], note: '客户正在预留商品时，不能取消或下架对应的寄售卡。' },
    ], related: ['trade', 'finance', 'reservation'],
  },
  {
    id: 'authenticity', category: 'counter', title: '真假卡与店铺声望',
    summary: '识破来访卖家的假卡后，可以低价收下或报警。', keywords: '假卡 真卡 观察 辨伪 伪装 制假 识破 声望 报警 警察 对质 服软',
    sections: [
      { heading: '卡牌从哪里来？', paragraphs: ['开包、拍卖和福袋中的卡都是真卡；来访卖家则可能带来假卡。收卡前先检查正反面和证书。'] },
      { heading: '如何识别？', paragraphs: ['翻面、放大和查号都不会收费。留意正面文字、图案是否反转或重复，以及卡背版本、朝向和印刷是否异常。普通磨损、偏心和闪光工艺不足以证明一张卡是假卡。', '评级卡可以对照证书上的卡图、卡名、系列、语言、编号和分数。已注销和查无记录是两种不同状态。'] },
      { heading: '当面指出假卡', steps: ['点「指出假卡」，勾选确实存在的一处错误再确认。选错会损失声望，也不会揭示这张卡的真伪。', '正确识破后可以当场对质。卖家可能重新报出更低的收购价，你可以收下，也可以报警。', '报警会结束这位卖家剩余的来访，但此前已经完成的交易不受影响。'] },
      { heading: '出售的代价', paragraphs: ['卖出的卡一旦是假卡，顾客或机构仍可能识破。被顾客发现会取消交易并损失声望；蒙混成交或售出已获认证的假卡也会损失声望。', '有些假卡会被伪装后流入市场。伪装只能掩盖外观破绽，无法改变它实际是假卡，也无法保证通过鉴定或顾客检查。'], note: '真伪、伪装和识别结果都是模拟游戏机制。' },
    ], related: ['owner', 'forgery', 'grading'],
  },
  {
    id: 'pack-route', category: 'packs', title: '电话订货与同行清货',
    summary: '预订卡包，也留意同行带来的特价现货。', keywords: '进货 补货 价格 成本 零售 许可 林经理 同行 供货商 电话 额度 老盒 系列 伊布 太晶',
    sections: [
      { heading: '同行清货', paragraphs: ['经营中会遇到同行上门清货。他们带来数量有限的老盒或特价卡包，整批收下通常比单买更划算。', '现货可以立即开包，不占官方预定额度，也不会直接解锁该系列的长期订货。'] },
      { heading: '官方供货', paragraphs: ['收下林经理的名片后，可以在「开包」里填写盒数并预订。预订时先付款，货会在下一个营业日送到；每日可订数量会随店铺成长增加。', '想长期订购新系列，还需要先在订货窗口解锁。系列、价格、数量和当前供货机会都会直接显示在窗口里。'] },
      { heading: '参考价格的边界', paragraphs: ['进货价与零售价是游戏参数，会参考日版发行价和可核实的历史行情，但不代表现实中的采购价或当前国内成交价。'] , note: '完整图鉴中的其他日文系列可以浏览；旧存档里的繁中封包只能查看或出售。' },
    ], related: ['opening', 'support', 'finance'],
  },
  {
    id: 'opening', category: 'packs', title: '开包流程与稀有度',
    summary: '逐包拆开或整盒开启，结果会直接进入卡册。', keywords: '抽卡 概率 爆率 保底 重复 RR SAR UR 单开 逐包 一键开盒 翻牌 光效',
    sections: [
      { heading: '怎样开包？', paragraphs: ['从库存里选择一盒或一包拆开。普通卡会自动翻开；高稀有卡可能保持卡背朝上并带有特殊提示，需要你手动揭晓。', '整盒结果在开盒时就会进入卡册，提前关闭演出不会丢卡。一键开启整盒会随店铺成长解锁，不会动用下一盒库存。'] },
      { heading: '卡池与概率', paragraphs: ['不同系列有各自的卡池和稀有度分布，也允许抽到重复卡。开包桌可以查看当前系列可抽到的卡和各档概率，实际数值以游戏内页面为准。'], note: '游戏概率经过模拟设计，不代表官方封入率。' },
    ], related: ['treasure', 'support', 'pack-route'],
  },
  {
    id: 'treasure', category: 'packs', title: '宝藏包：整包高稀有',
    summary: '偶尔会出现整包更容易见到高稀有的宝藏包。', keywords: '欧气 特效 金卡 SAR 神包 概率',
    sections: [
      { heading: '特殊的一包', paragraphs: ['拆包时偶尔会触发宝藏包。它会让整包更偏向高稀有卡牌，并出现专属光效；是否触发在每包抽取时独立决定。', '宝藏包仍遵循当前卡池，也可能出现重复普通卡，并不保证回本。实际触发概率会在开包页显示。'] },
      { heading: '结果怎样入册？', paragraphs: ['宝藏包开出的卡仍使用正常库存、品相和估值流程，不会额外赠送现金或抬高卡价。'] },
    ], related: ['opening', 'support', 'pack-route'],
  },
  {
    id: 'support', category: 'packs', title: '新手开包扶持与周转金',
    summary: '新手期开起始卡包时，游戏会补贴过低的基础卡值。', keywords: '补贴 保本 亏损 破产 新手保护 现金 太晶庆典',
    sections: [
      { heading: '谁能拿到补贴？', paragraphs: ['扶持只在新手期的有限开包次数内生效，并且只补贴起始系列的卡包。若本包基础卡值过低，差额会以现金补足；补贴直接记入账本，不增加营业额或经验。', '其他系列不会获得补贴，但开它们仍会占用剩余的扶持机会。'] },
      { heading: '次数与风险', paragraphs: ['当前存档还剩多少次机会会显示在百科上方。基础卡值不是卖卡后的实际回款，补贴也不保证开包一定赚钱。', '开包前最好留一部分现金周转。'] },
    ], related: ['first-day', 'pack-route', 'finance'],
  },
  {
    id: 'collection', category: 'packs', title: '收藏、筛选与高清鉴赏',
    summary: '在收藏册整理单卡、上架，并查看高清详情。', keywords: '库存 排序 中文 翻译 图片 卡背 3D 放大镜 图鉴 出售柜 卡柜 上架 补货',
    sections: [
      { heading: '整理你的卡牌', paragraphs: ['柜台点击「查看收藏册」，可以切换单卡和评级收藏。卡册支持搜索、筛选和排序，日版卡名会附中文备注。', '每张实体卡都会保留自己的品相、成本和历史；已上架的自有卡仍属于店铺资产。'] },
      { heading: '上架与改价', paragraphs: ['从卡册可以把卡放进「出售柜」，在那里改价或下架。顾客已经预留的卡不能改动。', '主柜台缺货时也可以直接点「补货」回到卡册挑卡，再回来继续接待。'] },
      { heading: '高清与像素世界', paragraphs: ['店铺与人物使用像素风，卡牌鉴赏保留高清原图。可以旋转卡牌、移动放大镜、缩放和翻面，发现的瑕疵会叠在对应位置。', '卡背和瑕疵用于游戏表现，并不是某张实物卡的扫描。'] },
    ], related: ['inspection', 'market', 'sources'],
  },
  {
    id: 'owner', category: 'owner', title: '交易、魅力与体力',
    summary: '提升店长能力，让客流和谈价更顺手。', keywords: '技能 等级 经验 体力 声望',
    sections: [
      { heading: '体力怎样使用？', paragraphs: ['提出报价和反复还价会消耗体力，接受当前报价、查看卡牌和普通交谈不会。体力不足时无法继续还价，但仍可直接成交；每天进入新营业日会恢复。'] },
      { heading: '店长能力', paragraphs: ['成交会积累店长经验。魅力提升后，来店客人会逐步增加；交易能力提升后，更容易找到合适的报价，也能获得更多议价机会。', '有效经营会改变店铺声望。声望越高，客人越多、买家也越愿意出价，但继续提升会越来越慢。'] },
    ], related: ['authenticity', 'trade', 'restoration'],
  },
  {
    id: 'forgery', category: 'owner', title: '制假师与游戏内伪装',
    summary: '把假卡伪装得更像真卡，或制作虚假评级卡砖。', keywords: '委托 假卡 伪装 制假 评级 卡砖',
    sections: [
      { heading: '两类委托', paragraphs: ['已识破的自有假卡可以委托伪装。伪装会遮住明显的印刷破绽，但顾客和评级机构仍可能识破。', '虚假评级卡砖会冒充获得高分认证的卡牌，但没有有效证书，评级机构也不会承认。'], table: craftTable },
      { heading: '师傅与风险', paragraphs: ['更高级的师傅会提高伪装效果，但费用、等待时间和被识破的风险也不同。委托前可以在窗口核对返还时间与预计费用。', '售卖伪装卡仍会损失声望，被机构识破时卡牌和费用都可能损失。'] },
    ], related: ['reservation', 'restoration', 'authenticity'],
  },
  {
    id: 'inspection', category: 'grading', title: '可见瑕疵与品相检查',
    summary: '用放大镜检查正反面，查看已发现的瑕疵和店主估分。', keywords: '白点 磨损 刮痕 污点 压痕 放大镜 四角 3D 旋转 背面 估分',
    sections: [
      { heading: '如何检查？', steps: ['打开卡牌详情，移动放大镜查看卡面，拖动或按方向键旋转，空格翻面，Home 重置。', '移动鼠标或使用键盘可以把镜片移到卡边与四角，滚轮可以缩放。', '发现的瑕疵会写入这张卡的记录。检查完后按 Esc 或点 × 返回原交易。'] },
      { heading: '店主估分怎么看？', paragraphs: ['每张卡在入库时就有自己的品相。边角磨损、白点、刮痕、污点和压痕都会影响判断；漏看瑕疵就会高估这张卡。', '店主和顾客各自根据发现的瑕疵估分。正式评级会考虑正反面的完整品相，修复则可能改善，也可能留下新损伤。'], note: '卡背、厚度和瑕疵是游戏模拟，并非实物扫描或真实机构鉴定。' },
    ], related: ['restoration', 'grading', 'collection'],
  },
  {
    id: 'restoration', category: 'grading', title: '工作室的拆壳与修复',
    summary: '选择师傅处理拆壳、修复或拆壳后修复。', keywords: '维修 提升 降低 评级 材料费 拒评 风险',
    sections: [
      { heading: '批量委托', paragraphs: ['点柜台「工作室」，选择业务和师傅，再从收藏册选卡。选好的卡会加入委托单，提交前可以撤回。', '核对费用、风险和返还时间后确认，完工的卡会自动回到卡册。在途卡仍属于店铺资产，进度可在委托记录里查看。'] },
      { heading: '拆壳', paragraphs: ['拆壳会取消评级和溢价，并注销原来的证书；之后重新送评会获得新记录。可以只拆壳，也可以在拆壳后交给同一位师傅继续修复。'] },
      { heading: '修复', paragraphs: ['修复会尝试改善一处较明显的损伤，但不保证成功，也可能新增损伤。每次处理都会留下痕迹，送评时可能被发现。'], table: craftTable },
      { heading: '找哪一位师傅？', paragraphs: ['普通师傅费用较低，但结果波动更大；专业和大师师傅更稳妥，也需要更长等待时间。处理前可以直接在委托窗口比较费用、名额和风险。', '修复真卡被机构拒评时，卡会退回，评级费通常不会退。'] },
    ], related: ['grading', 'inspection', 'forgery'],
  },
  {
    id: 'grading', category: 'grading', title: '评级机构与送评',
    summary: '比较机构、速度和费用，再把未评级卡送去认证。', keywords: 'PSA BGS CCIC PCG CGC 10分 分数 认证 没收 返回 天数 补差 领取 快评 慢评',
    sections: [
      { heading: '委托与机构', paragraphs: ['评级开放后，可以在评级窗口比较各机构的费用、速度和特点，再选择慢评或快评。选卡并确认后先预付费用，等待机构返件。'], table: { headers: ['机构', '特点'], rows: AGENCIES.map(agency => [agency.id, agency.description]) } },
      { heading: '返件与领卡', paragraphs: ['如果选择的是按卡价收费的机构，部分卡在返件后可能需要补款。评级窗口会显示应付金额；付款后才能领取卡牌。', '无需补款的卡会自动入册。暂时不领的卡仍占用委托记录，但补款金额会保留。'] },
      { heading: '手动送评与预估', paragraphs: ['检查正反面后，送评按钮会按你已经发现的瑕疵给出预估范围。漏检可能让实际评分低于预估。自动评级仪则按完整品相给出预估。', '第一次漏检但评级成功时，返件会标出所有瑕疵，方便回看漏在哪里。'] },
      { heading: '机构怎样打分？', paragraphs: ['不同机构的最低分、分数间隔和严格程度不同。品相完整、瑕疵越少越轻，越有机会得到高分；评分在送评时确定，返件时公布。', '无瑕卡通常会获得该机构的最高评价。更换机构会改变实际评分，但不会改变店长的个人估分。'] },
      { heading: '修复与假卡审查', paragraphs: ['修复过的卡在送评时可能被识别为处理卡并遭到拒评。处理次数越多、痕迹越明显，风险越高。', '假卡和伪装卡也可能被机构识破；一旦确认，卡牌与评级费可能被没收。少量漏检卡会进入流通，但它仍然是假卡。'] },
      { heading: '证书查询', paragraphs: ['领到的评级卡可以在详情中查看证书。没有卡时，也可以从委托记录输入证书编号查档，对照登记资料与实物。'] },
    ], related: ['inspection', 'restoration', 'authenticity'],
  },
  {
    id: 'auction', category: 'world', title: '闭店拍卖：和对手竞价',
    summary: '打烊后预览真卡拍品，再决定是否与对手竞价。', keywords: '竞拍 竞价 博弈 对手 预算 拍卖会 落槌 退出',
    sections: [
      { heading: '先预览，再开始', paragraphs: ['店铺成长后，打烊时可以进入星光拍卖会。进入后先查看拍品和起拍价，点击「开始拍卖」后才正式开始叫价。', '拍品会按顺序上场，压轴的高价卡可能到最后才揭晓。'] },
      { heading: '怎样竞价？', paragraphs: ['你可以决定是否继续加价，也可以放弃当前拍品。对手有各自愿意支付的上限和整场可用预算，买下前面的拍品后，之后能出的钱会减少。', '有时抬价可以把对手的预算耗在前面，也可能让自己按最高出价买下。退出整场会结束当晚活动，已经领先的拍品仍会成交。'] },
    ], related: ['weekly-auction', 'blind-box', 'day', 'inspection'],
  },
  {
    id: 'weekly-auction', category: 'world', title: '每日主题送拍',
    summary: '按当天主题从收藏里选卡，交给藏家们竞价。', keywords: '主题 专场 每日 送拍 拍卖会 加速 快进 保留价 起拍 流拍 佣金 PSA',
    sections: [
      { heading: '每天一个收藏主题', paragraphs: ['店铺成长后，打烊时可以在后街查看今天的送拍主题。选卡和排序都在送拍窗口里完成；没有合适卡牌时，可以选择其他夜间活动。'] },
      { heading: '选卡与保留价', paragraphs: ['从满足主题的自有卡里挑选拍品，并为每张卡设置愿意接受的最低价。设置过高容易流拍，设置过低则可能卖便宜。', '开场前可以撤回；开场后卡牌会锁定，直到成交或流拍后才结算。'] },
      { heading: '竞价与结算', paragraphs: ['藏家会按各自的兴趣和预算举牌。成交后扣除拍卖佣金，余款进入账本；没人出到保留价时会流拍，原卡退回。', '可以调整播放速度或暂停竞价，这些操作只改变观看节奏，不改变出价和结果。'] },
    ], related: ['auction', 'collection', 'finance', 'day'],
  },
  {
    id: 'blind-box', category: 'world', title: '评级福袋与剩余奖池',
    summary: '从剩余奖池抽一张满分真卡，抽走后不放回。', keywords: '扭蛋机 摇柄 抽奖 概率 盲抽 奖品 奖等 估值 剩余 补货 评级机构 抽奖记录 10分',
    sections: [
      { heading: '机构奖池', paragraphs: ['打烊后去后街，可以切换不同机构的福袋奖池。每袋包含一张满分真卡；抽出的卡会从该机构的奖池中移除，各池进度独立保留。'] },
      { heading: '奖等与余量', paragraphs: ['奖池里的卡会按价值划分奖等，大奖数量更少。橱窗显示各档估值范围和剩余数量，抽取后会实时更新。', '大奖被抽完后可以提醒老板补货；全部售罄时也会安排下一次补货。'] },
      { heading: '购买与记录', paragraphs: ['点击摇柄购买一袋，再沿封口撕开。每袋价格由当前奖池的总体价值决定，窗口会直接显示价格；实际卖出金额仍取决于之后的市场行情。', '抽奖记录会保留最近的结果，补货后仍可回看。'] },
    ], related: ['auction', 'grading', 'finance'],
  },
  {
    id: 'market', category: 'world', title: '随机行情与单卡价格',
    summary: '价格会受卡牌本身、收藏热度和临时新闻影响。', keywords: '涨价 跌价 升值 贬值 价格走势 定价 人气 皮卡丘 失窃 证书 注销 停收 梵高 地区冠军赛 同名 异画 卡组',
    sections: [
      { heading: '卡圈新闻与地区赛事', paragraphs: ['冠军牌表、再版消息、热门宝可梦或评级机构动态，都可能暂时推高或压低相关卡牌。早报和单卡走势会列出当前事件及到期时间。', '赛事和新闻事件是游戏创作或模拟内容，不代表现实市场消息。'] },
      { heading: '证书事件', paragraphs: ['评级卡失窃或证书注销会带来交易风险。你可以在柜台、卡牌鉴赏或评级记录中查询本存档的模拟证书；需要自己对照卡面与登记资料。', '转手后被发现证书失效时，买家可能追责并影响店铺声望。'] },
      { heading: '卡牌为什么值这些钱？', paragraphs: ['单卡参考价会综合稀有度、所属系列、卡面内容、人气宝可梦、品相或评分，以及当前行情。不同系列和角色卡牌的收藏热度会明显不同。', '评级卡通常比同款裸卡更值钱，但低分不一定收回评级成本，不同机构的认可程度也会影响价格。具体构成可以从卡牌详情里的估值说明查看。'] },
      { heading: '行情怎样影响经营？', paragraphs: ['临时行情只会改变当前参考价，不会永久改写卡牌基础价值。事件结束后，价格会恢复原本水平；多个事件同时出现时，影响会叠加。', '参考价会影响推荐售价和买家意愿。没有开启自动定价时，已经上架的卡会继续保持你的标价；单卡走势会显示价格变化和当前事件。'] },
    ], related: ['finance', 'collection', 'sources'],
  },
  {
    id: 'sources', category: 'world', title: '卡图、资料来源与开发灵感',
    summary: '真实日版卡图、按需缓存，以及模拟数据的边界。', keywords: '版权 API 图片 无法载入 缓存 本地 下载 TCGdex 当铺人生 TCG模拟器',
    sections: [
      { heading: '日版卡牌资料', paragraphs: ['当前提供日文卡池和系列目录，卡名附简体中文备注。资料主要来自 TCGdex、宝可梦日本官方卡牌检索和经核实的日版目录。部分卡牌仍缺资料或卡图，不代表已经收录历史上所有 PTCG 卡牌。', '旧存档的繁中单卡和封包仍可查看与出售。卡背、品相、3D、抽取概率和评级结果均为游戏模拟或参考。'], links: [{ label: '日文官方卡牌库', href: 'https://www.pokemon-card.com/card-search/' }, { label: 'TCGdex', href: 'https://tcgdex.dev/' }, { label: 'TCGplayer 日版目录', href: 'https://tcgcsv.com/tcgplayer/85/23637/products' }] },
      { heading: '卡图为什么有时加载失败？', paragraphs: ['图片会优先读取本机缓存，没有副本时才从来源下载。列表使用缩略图，鉴赏使用高清图；卡图缓存与经营存档彼此独立。', '第一次下载失败时，需要等来源恢复。游戏没有预先下载全部卡图，因此不是完全离线游戏。'] },
      { heading: '开发灵感与版权', paragraphs: ['经营、进货与开包循环参考《TCG 模拟器》；柜台交易、议价与拍卖博弈参考《当铺人生》《当铺人生 2》和《深空当铺：可能是偷的》。本作是非官方爱好者模拟游戏。', '© Pokémon / Nintendo / Creatures / GAME FREAK。卡牌、角色与机构名称等相关权利归各自权利人所有。'] },
    ], related: ['save', 'collection', 'market'],
  },
  {
    id: 'save', category: 'world', title: '自动存档与备份',
    summary: '每日结算写入当前存档，标题页可以导出 JSON。', keywords: '保存 导出 丢失 重置 刷新 端口 清除 数据',
    sections: [
      { heading: '保存在哪里？', paragraphs: ['新建存档时会生成独立的随机种子。每天完成结算后，进度才会写入本机；下次加载会从最近一次结算继续。'] },
      { heading: '给小店留份备份', steps: ['在标题页打开「加载存档」。', '在对应存档上选择「导出」，保存 JSON 文件。', '清除网站数据或重新开始前，先保管好需要的备份。'], note: '经营存档和卡图缓存相互独立；有图片缓存不代表保存了游戏进度。' },
    ], related: ['day', 'sources', 'finance'],
  },
]

/** The handbook grows with the shop instead of advertising unavailable services. */
export function visibleEncyclopediaArticles(state:GameState):EncyclopediaArticle[] {
  const level=unlockLevel(state)
  const minimum:Record<string,number>={forgery:5,auction:2,'weekly-auction':2,'blind-box':3,grading:3,restoration:4}
  const blocked=[
    ...(!featureUnlocked(state,'afterHours')?['拍卖','福袋']:[]),
    ...(!featureUnlocked(state,'restoration')?['工作室','拆壳','修复']:[]),
    ...(!featureUnlocked(state,'shelfAutomation')?['自动理货','自动补货','自动定价']:[]),
    ...(!featureUnlocked(state,'forger')?['制假','伪装']:[]),
    ...(!featureUnlocked(state,'grading')?['评级','送评']:[]),
    ...(level<5?['补差']:[]),
    ...AGENCIES.filter(a=>a.level>level).map(a=>a.id),
  ]
  const unavailable=blocked.length?new RegExp(blocked.join('|')):undefined
  const clean=(text:string)=>text.split(/(?<=[。！？；])/u).filter(s=>!unavailable?.test(s)).join('')
  return ENCYCLOPEDIA_ARTICLES.filter(a=>level>=(minimum[a.id]??1)&&((a.id!=='grading'&&a.id!=='blind-box')||featureUnlocked(state,'grading'))).map(a=>{
    let article:EncyclopediaArticle={...a,sections:a.sections.map(s=>({...s}))}
    if(a.id==='levels')article={...article,summary:'支付搬迁费用即可逐站升级店铺。',sections:[article.sections[0],{heading:'目前学会的经营本领',steps:guidesForLevels(0,level).map(g=>`Lv.${g.level}：${g.title}。`),note:'尚未解锁的工具暂不显示；升级后周叔会在柜台指导。卡包许可仍需独立付费解锁。'}]}
    if(a.id==='grading')article.sections=article.sections.map(s=>s.table?{...s,table:{headers:s.table.headers.filter((_,i)=>i<4||featureUnlocked(state,'restoration')),rows:s.table.rows.filter(row=>AGENCIES.some(agency=>agency.id===row[0]&&agency.level<=level)).map(row=>row.filter((_,i)=>i<4||featureUnlocked(state,'restoration')))}}:s)
    article.sections=article.sections.filter(s=>!unavailable?.test(s.heading)).map(s=>({...s,paragraphs:s.paragraphs?.map(clean).filter(Boolean),steps:s.steps?.map(clean).filter(Boolean),note:s.note?clean(s.note):undefined,table:s.table?{...s.table,rows:s.table.rows.filter(row=>!unavailable?.test(row.join(' ')))}:undefined}))
    article.sections=article.sections.filter(s=>s.paragraphs?.length||s.steps?.length||s.note||s.table?.rows.length||s.links?.length)
    return {...article,summary:clean(article.summary),keywords:article.keywords.split(/\s+/).filter(word=>!unavailable?.test(word)).join(' ')}
  })
}
