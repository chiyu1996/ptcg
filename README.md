# PTCG：可能是假的

《PTCG：可能是假的》是一款以宝可梦集换式卡牌为题材的单人卡店经营模拟游戏。你在晴空镇的街角接手一间旧铺，既是店主，也是收藏家。

开店第一天，客人带来一张水君 V。店里的参考价只有 **¥375**，对方却开口就要 **¥660**。你正准备还价，忽然想到一个更要紧的问题。

**这张卡，是真的吗？**

![街角旧铺的柜台前，卖家为水君 V 开价 ¥660，店内参考价为 ¥375](docs/images/gameplay/counter.webp)

## 游戏玩法

### 柜台上的讨价还价

有人急着把手里的卡换成现金，有人愿意为了补齐收藏多出一点。每位客人的预算、眼光和耐心都不同。你可以直接收购，也可以替人寄售，赚取佣金和差价。

开价再离谱，也不代表卡是假的。用放大镜检查卡名和图案有没有印反，翻面核对卡背。遇上评级卡，还能查证书，对照登记的卡图和分数。要是把假卡卖给了顾客，赔上的还有小店的信誉。

| 放大镜下的卡背 | 识破假卡，警方到场 |
| :---: | :---: |
| ![检查水君 V 卡背，放大镜下可见一处污点](docs/images/gameplay/inspection.webp) | ![警方到店带走涉假卖家，店铺声望提升](docs/images/gameplay/police.webp) |

### 拆到心头好，卖掉还是留下？

「太晶庆典 ex」「宝可梦 151」「伊布英雄」等七个日版系列里，藏着许多值得追的卡。卖掉一张卡，图鉴里依然会留下它的记录。系列收集得越齐，收藏家预约收购时愿意给的溢价就越高。

品相好的稀有卡还有机会拿到满分。下图中，月亮伊布 ex 的游戏估值从 ¥625 涨到了 ¥1,875。可一旦漏看了边角的磨损，送评回来也可能连评级费都赚不回。

| 最后一张翻出月亮伊布 ex | 评级归来，拿到满分 |
| :---: | :---: |
| ![太晶庆典 ex 的开包结果，月亮伊布 ex 闪着金光](docs/images/gameplay/pack.webp) | ![游戏中的月亮伊布 ex 获得 10 分评级，参考价为 ¥1,875](docs/images/gameplay/grade.webp) |

### 从街角旧铺到云端殿堂

白天守柜台，打烊后还有后街拍卖和福袋。攒下的营业款，够不够在拍卖会上多叫一轮价？别忘了，下周还有房租要付。

随着生意越做越大，你能拓展货源、委托师傅拆壳和修复，经历六次搬迁，把店开到豪华大厦 60 层。窗外的街景换成了云海，客人更多了，租金也跟着涨了。

| 打烊后的仓库拍卖 | 豪华大厦顶层的云端殿堂 |
| :---: | :---: |
| ![后街的仓库拍卖现场，多位竞拍者举牌出价](docs/images/gameplay/auction.webp) | ![夕阳下的顶层卡店，柜台前摆满了待售单卡](docs/images/gameplay/penthouse.webp) |

## 参考游戏

从整盒进货、拆包收藏到单卡销售，卡店的日常经营参考了《TCG 卡牌商店模拟器》（TCG Card Shop Simulator）。

《当铺人生》《当铺人生 2》和《深空当铺：可能是偷的》启发了柜台上的讨价还价、对顾客心理的判断，以及拍卖时的竞价博弈。游戏里的卡圈新闻也取材于宝可梦卡牌收藏圈的趣闻。

## 数据与素材来源

| 内容 | 来源与用途 |
| --- | --- |
| 日版卡牌与卡图 | 主要来自 [TCGdex](https://tcgdex.dev/)，部分系列和卡牌详情参考[宝可梦日本官方卡牌检索](https://www.pokemon-card.com/card-search/)。通过 [TCGCSV 收录的 TCGplayer 日版目录](https://tcgcsv.com/tcgplayer/85/23637/products) 核对「伊布英雄」等系列的卡号和稀有度。 |
| 中文卡名 | 结合 [PokéAPI 物种名称](https://github.com/PokeAPI/pokeapi/blob/master/data/v2/csv/pokemon_species_names.csv)、TCGdex 日文与繁体中文卡名及人工校对结果。旧版繁中卡池还使用了[宝可梦台湾官方卡牌资料](https://asia.pokemon-card.com/tw/card-search/)。 |
| 卡包价格 | 部分卡包参考日版发行价、TCGplayer 历史价格和 [Exchange API](https://github.com/fawazahmed0/exchange-api) 的历史汇率。 |
| 卡背与人物 | [日版卡背](https://github.com/arunbab996/pokemontcg/blob/bd11c3ebde5cc62a39fd0dd6e8047e2a6eca2de1/public/cardback-jp.jpg)和[国际版卡背](https://github.com/suenz001/ptcg-tw-sim/blob/main/src/lib/assets/pokemon-card-back.jpg)采用通用参考图。柜台人物和警察立绘取自 [Pokémon Showdown](https://play.pokemonshowdown.com/sprites/trainers/) 的素材目录，其中包含社区作者的重绘作品。 |

**游戏内的金额均为虚拟游戏币。** 单卡估值由稀有度、系列、人气和游戏内行情等因素决定。开包概率、卡牌磨损、真伪和评级结果均由游戏模拟，不能作为现实交易、鉴定或判断官方出卡概率的依据。

## 版权声明

《PTCG：可能是假的》是一款**非官方、非商业的粉丝向同人二创游戏**，仅供爱好者交流。宝可梦官方未参与本作的开发或发行。

宝可梦相关角色、卡牌插画、包装图等原作内容的版权归宝可梦及其相关权利人所有（© Pokémon / Nintendo / Creatures / GAME FREAK）。其他作品、商标及社区重绘素材的权利归各自权利人所有。标注来源不代表获得转载、改编或再分发许可。

**如有侵权，请联系我，我会及时删除相关内容。**
