# 剧情与数值配置

改台词到 [src/data/story](../src/data/story)，调价格、评分和交易参数到 [src/data/balance](../src/data/balance)。文件均为 UTF-8 JSON，编辑时保留双引号，不写注释和末尾逗号。配置随游戏打包，已发布的桌面版需要重新构建后才会使用新配置。

## 配置文件位置

| 内容 | 位置 | 说明 |
| --- | --- | --- |
| 剧情、台词、新闻与升级指导 | [src/data/story](../src/data/story) | 按场景拆分的 UTF-8 JSON |
| 定价、评分、收费、行情、交易与拍卖参数 | [src/data/balance](../src/data/balance) | 数值和概率 JSON |
| 卡牌品相数据 | [src/data/balance/card-subjects.json](../src/data/balance/card-subjects.json) | 特殊卡面、道具区间、双角色和群像名单 |
| 收卡委托人数、期限与溢价 | [src/game/collectors.ts](../src/game/collectors.ts) | 当前在规则模块中集中定义 |
| 存档校验与迁移 | [src/game/storage.ts](../src/game/storage.ts) | 字段范围、旧档转换和兼容检查 |

## 修改剧情

| 想改的内容 | 配置文件与字段 |
| --- | --- |
| 周叔开场、房租、鉴定教学、供货商、同行来意 | [visits.json](../src/data/story/visits.json) 的 `opening`、`rent`、`appraisal`、`mentorAppraisal`、`supplier`、`peer` |
| 升级时出现的指导页 | [guides.json](../src/data/story/guides.json)，按数组顺序展示所有跨过的等级 |
| 顾客进店、估分、议价、假卡、成交、离店 | [counter.json](../src/data/story/counter.json) 的 `arrival`、`opinion`、`offer`、`bargain`、`counterfeit`、`deal`、`leave` |
| 顾客档案和店铺地点介绍 | [customers.json](../src/data/story/customers.json) 和 [journey.json](../src/data/story/journey.json) |
| 每日涨跌的标题和原因 | [market-headlines.json](../src/data/story/market-headlines.json) 的 `pokemon`、`rarity`，各自分为上涨 `rising` 和下跌 `falling` |
| 地区冠军赛战报 | [championships.json](../src/data/story/championships.json) 的 `title`、`card`、`description` |
| 行业新闻与行情专题 | [news.json](../src/data/story/news.json) 的 `industry`，专题在 `industry.specials` |
| 主持人台词、竞价气泡和拍卖记录 | [auctions.json](../src/data/story/auctions.json) 和 [auction-events.json](../src/data/story/auction-events.json) |

例如要改收藏家首单报价，打开 `counter.json`，只改 `offer.firstCollector` 的值即可。

```json
"firstCollector": "这张我很喜欢！我出 ¥{offer}，预算是 ¥{wallet}。"
```

- 保留原有占位符和大小写，位置可以调整。同名字段在不同场景可能使用不同的货币格式，请沿用原句中 ¥ 的写法。不要把表达式或 HTML 写进模板。
- 开场段落可增删。`{gift}` 在有赠盒时插入赠盒说明，没有赠盒时为空。同行来意从 `peer.reasons` 抽取，至少留一条，每条不超过 200 字符。柜台最终消息须少于 2,000 字符。
- 增加升级指导可复制同类条目，修改 `level`、`title` 和 `text`。沿用已有的 `page` 和 `article` 标识。升级从 2 跨到 4 时，依次显示配置里的 3、4 级条目。
- 改文案后，新事件使用新内容。已写进存档的顾客发言、同行来意和拍卖记录保留原文。不要重排顾客档案，存档按位置索引顾客。

场景选择和插值在 [src/game/story](../src/game/story)。新增交易分支时，在游戏逻辑里判定结果，把金额等事实传给对应场景函数。剧情配置不执行脚本，也不负责扣款、发卡或推进存档。账本中有统计依赖的固定格式，改对白无需改流水。

## 扩充卡圈新闻

每日行情按实际卡池抽取宝可梦或稀有度。给对应方向追加 `title` 和 `description`，标题用固定短句，正文里的 `{name}` 会替换为目标名称。四组各保留至少一条。系统优先避开近期标题，编辑文案不会消耗来客、拍卖或开包的随机数。

当日行情抽到上涨时，按 [market.json](../src/data/balance/market.json) 的 `market.championshipChance` 尝试刊登地区冠军赛战报。只选卡池里有对应主力卡、近期没有刊登的报道，缺少候选时照常刊登其他涨价新闻。涨幅和持续时间沿用日常上涨规则。

在 [championships.json](../src/data/story/championships.json) 追加战报时，`title` 写地区和赛站，`card` 填游戏里的简体完整卡名，去掉空格，保留 ex、VMAX 等后缀和大小写。正文 `description` 用 `{card}` 引用主力卡，写明选手、卡组和夺冠经过。赛事按完整卡名联动所有印刷版本，例如「轰鸣月ex」普通版和异画版同涨，「轰鸣月」不受该报道影响。运行 `npm run test:game -- test/unit/game/championships.test.ts` 核对卡名。

每 6 个营业日的前两天刊登一条专题，每轮打乱顺序，全部轮过后再重新抽取。失窃、停收、美术馆联名沿用原排期。新增专题需要在两个 JSON 中使用相同的英文键，例如 `reprint151`。

- [news.json](../src/data/story/news.json) 的 `industry.specials` 写标题和正文。现实题材按游戏世界改编，涨跌幅和持续时间由界面自动展示。
- [market.json](../src/data/balance/market.json) 的 `market.specials` 写 `kind`、`key` 和 `multiplier`。支持系列（`set` 和卡包 ID）、宝可梦（`pokemon` 和简体中文名）、稀有度（`rarity` 和档位 ID）或全部评级卡（`graded` 和 `graded`）。倍率需在 0.5–2 之间，例如 0.8 表示下跌 20%。

已发布的行情随存档保留到期。同一专题跨天只计一次。运行 `npm run test:game -- test/unit/game/industry.test.ts test/unit/game/story/news.test.ts` 检查配置与轮换。

## 调整数值

| 文件 | 主要参数 |
| --- | --- |
| [pricing.json](../src/data/balance/pricing.json) | `rarityPrices` 默认基础价，`seriesBasePrices` 系列分档基础价，`seriesPremium` 系列加成，`subjectFactors` 卡面倍率，`popularPokemon` 人气角色和别名，`additionalStarPremiumShare` 其他同框角色的溢价占比 |
| [card-subjects.json](../src/data/balance/card-subjects.json) | 道具卡号区间、特殊卡面、双角色和群像名单 |
| [scoring.json](../src/data/balance/scoring.json) | 瑕疵生成、扣分、机构评分、评级仪、顾客漏判和裸卡估分标准 |
| [grading-prices.json](../src/data/balance/grading-prices.json) | 评分对价格的影响、满分曲线、机构溢价、评级收费档位和寄送时间 |
| [market.json](../src/data/balance/market.json) | 涨跌事件、行情倍率范围、卖家出价、查验概率、修复费用与结果概率 |
| [trading.json](../src/data/balance/trading.json) | 顾客钱包、首单、出价、议价、鉴定估价范围、寄售佣金与批量回收 |
| [auctions.json](../src/data/balance/auctions.json) | 仓库和周拍的起拍、跟价、预算和佣金，福袋回报率和奖级门槛 |
| [packs.json](../src/data/balance/packs.json) | 卡包目录、进价、零售、解锁费、新手补贴和同行折扣 |

| 改价项目 | 规则 |
| --- | --- |
| 计算顺序 | 先取基础价，再乘系列、卡面、人气等加成；所有加成相乘后取整 |
| 示例 | `rarityPrices.special` 为 250、人气倍率 2.5、无其他加成时，裸卡价格为 ¥625 |
| 系列键 | 使用大写 |
| 完整说明 | 见[单卡游戏定价](market-prices.md) |

**改评分**时，`condition.penalties.edge` 的三个值依次对应轻微、明显、严重的边缘瑕疵。机构按 `severityDeductions` 直接扣分，或按 `wearFactor` 和 `gemTolerance` 计算磨损与满分容忍度。`tolerance` 影响实际评级落在估分区间上限的概率。生成参数的 `Cutoff` 是累计分界，`kindPool` 中重复项代表抽样权重。保留 1–10 分和现有机构步长，以兼容历史估分记录。

| 字段 | 作用或规则 |
| --- | --- |
| `condition` | 控制 1–9 分的线性权重，9 分等于裸价 |
| `rawPerfectMultiplier` | 影响顾客对未评级满分卡的出价 |
| `gemCurve` | 每一对数值是裸价和满分参考价 |
| `gemPremium` | 仅放大超出裸价的部分 |
| `feeTiers` | 按上限升序排列，最后一档用 `null` 表示无上限 |

| 数值写法 | 含义 |
| --- | --- |
| 倍率 `1.25` | 原值的 125% |
| 普通概率或佣金率 | 通常用 0–1 小数 |
| `Percent` 字段 | 使用百分数，例如 `35` 表示 35% |

## 发布与存档

1. 只改台词无需更新价格版本。调整基础定价、角色倍率或评级价格后，若要让已有藏卡同步重估，将 `pricing.json` 的 `pricingRevision` 改成一个未用过的版本号。读档按原有迁移逻辑更新参考价，保留成本、已谈报价、手动标价和历史流水。单改评分不会重发已取得的证书。
2. [history.json](../src/data/balance/history.json) 保存已发布的进货条款、评级补款档位和满分曲线，仅供旧档校验。首次迁移已经收录当前版本。以后发布下一套价格之前，把即将替换且尚未归档的规则追加到相应数组。同步保留寄售、周拍和福袋配置中的 `previousCommissions`、`previousBudgetCap`、`previousPrices`。保留卡包 ID 和目录顺序。
3. 运行 `npm run typecheck` 和 `npm test`。部分回归测试固定了已发布的金额和文案，主动调整平衡后需核对预期差异。`test/unit/game/balance-override.test.ts` 演示如何隔离测试一套新卡价和评分。运行 `node test/story/check.mjs` 可用独立浏览器存档验证开场至打烊。
