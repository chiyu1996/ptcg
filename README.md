# PTCG：可能是假的

《PTCG：可能是假的》是一款以宝可梦集换式卡牌为题材的单人卡店经营模拟游戏。你在晴空镇的街角接手一间旧铺，既是店主，也是收藏家。

开店第一天，卖家带来一张喷火龙。店里的推荐价是 **¥281**，他只要 **¥129**。你已经摸到了抽屉里的钱，忽然觉得卡面有点不对劲。

**这张卡，是真的吗？**

![街角旧铺里，一名戴红头巾的卖家向店主出售喷火龙，推荐价 ¥281，对方只要 ¥129](docs/images/gameplay/counter.jpg)

[游玩指南](docs/project-guide.md) · [Windows 客户端](docs/windows-desktop.md)

## 单文件网页版

运行 `npm run build:html` 会生成 `release/PTCG-<版本>-single.html`。文件包含游戏代码、样式、卡池资料、界面图片、音效和 M6 卡图，可以直接双击游玩，不需要启动服务器。其他系列的卡牌图片仍从 TCGdex 加载，因此首次展示这些卡图时需要网络。

## 游戏玩法

白天守着柜台，和客人买卖卡牌、谈价或接寄售；打烊后开包、逛拍卖、抽福袋，再把赚来的钱投进下一间店面。

### 柜台交易

每位客人都有自己的预算、眼光和耐心。你可以还价，也可以直接成交；卡是真是假，要自己翻面、放大、查证书。发现破绽可以当场指出，看走眼则会损失金钱和声誉。

| 检查卡面与品相 | 指出具体破绽 |
| :---: | :---: |
| ![检查卡牌正面与品相](docs/images/gameplay/inspection.jpg) | ![勾选假卡的印刷破绽](docs/images/gameplay/evidence.png) |

### 修复与制假

有瑕疵的卡可以送去修复或拆壳重评，但不一定变好，留下的痕迹也可能在评级时被发现。再往后还能委托制假：把假卡伪装得更像真卡，或做成虚假评级卡砖；看起来更值钱了，风险也更高。

| 委托修复 | 确认委托 |
| :---: | :---: |
| ![在工作室选择修复方式和师傅](docs/images/gameplay/workshop.jpg) | ![核对修复委托](docs/images/gameplay/commission.jpg) |

### 开包、收藏与评级

从卡包里追稀有卡，卖掉后仍会留在图鉴里。品相好的卡可以送评，搏一张高分证书；漏看瑕疵、藏着修复痕迹或送出假卡，都要自己承担后果。

| 拆开卡包 | 送评评级 |
| :---: | :---: |
| ![拆开卡包查看本包结果](docs/images/gameplay/reveal.jpg) | ![送评前检查卡面和估分](docs/images/gameplay/grade-desk.jpg) |

### 打烊之后

收藏家每天会发来求购帖。晚上还能参加拍卖会、把卡送去主题送拍，或去秘宝福袋试试手气。行情和运气每天都在变化。

| 收卡求购 | 星光拍卖会 | 秘宝福袋 |
| :---: | :---: | :---: |
| ![收藏家发来的求购帖](docs/images/gameplay/collectors.jpg) | ![星光拍卖会现场](docs/images/gameplay/auction.jpg) | ![秘宝福袋奖池](docs/images/gameplay/blind.jpg) |

### 把店越开越大

交房租、攒口碑、搬去更大的店。新地点会带来更多客人和新生意，最终可以把街角旧铺开到豪华大厦顶层。

![店铺搬迁与升级路线](docs/images/gameplay/journey.jpg)

## 参考游戏

从整盒进货、拆包收藏到单卡销售，卡店的日常经营参考了《TCG 卡牌商店模拟器》（TCG Card Shop Simulator）。

《当铺人生 2》和《深空当铺：可能是偷的》启发了柜台上的讨价还价、对顾客心理的判断，以及拍卖时的竞价博弈。游戏里的卡圈新闻也取材于宝可梦卡牌收藏圈的趣闻。

## 数据与素材来源

| 内容 | 来源与用途 |
| --- | --- |
| 日版卡牌与卡图 | 主要来自 [TCGdex](https://tcgdex.dev/)，部分系列和卡牌详情参考[宝可梦日本官方卡牌检索](https://www.pokemon-card.com/card-search/)。通过 [TCGCSV 收录的 TCGplayer 日版目录](https://tcgcsv.com/tcgplayer/85/23637/products) 核对「伊布英雄」等系列的卡号和稀有度。 |
| 中文卡名 | 结合 [PokéAPI 物种名称](https://github.com/PokeAPI/pokeapi/blob/master/data/v2/csv/pokemon_species_names.csv)、TCGdex 日文与繁体中文卡名及人工校对结果。旧版繁中卡池还使用了[宝可梦台湾官方卡牌资料](https://asia.pokemon-card.com/tw/card-search/)。 |
| 卡包价格 | 部分卡包参考日版发行价、TCGplayer 历史价格和 [Exchange API](https://github.com/fawazahmed0/exchange-api) 的历史汇率。 |
| 卡背与人物 | [日版卡背](https://github.com/arunbab996/pokemontcg/blob/bd11c3ebde5cc62a39fd0dd6e8047e2a6eca2de1/public/cardback-jp.jpg)和[国际版卡背](https://github.com/suenz001/ptcg-tw-sim/blob/main/src/lib/assets/pokemon-card-back.jpg)采用通用参考图。柜台人物和警察立绘取自 [Pokémon Showdown](https://play.pokemonshowdown.com/sprites/trainers/) 的素材目录，其中包含社区作者的重绘作品。 |

**游戏内的金额均为虚拟游戏币。** 单卡估值由稀有度、系列、人气和游戏内行情等因素决定。开包概率、卡牌磨损、真伪和评级结果均由游戏模拟，不能作为现实交易、鉴定或判断官方出卡概率的依据。

## 参与贡献

第一版目前只收录了日版近几年比较经典的卡包。如果你想加入简中卡包或其他日版卡包，欢迎通过 [Issue](https://github.com/chiyu1996/ptcg/issues) 或 QQ 群（1074466976）反馈。也欢迎[提交 Pull Request](https://github.com/chiyu1996/ptcg/pulls)，分享更好的美术作品，一起把游戏做得更完善。

## 开源许可

本项目的原创代码及配套文档采用 [MIT 许可证](LICENSE)，允许使用、修改、分发和商用。所有副本或包含原作实质性部分的版本都须保留版权声明和许可声明。

MIT 许可证不涵盖第三方卡图、角色立绘、音频、商标或数据。使用这些内容时，请遵守各自的授权条款。第三方依赖沿用各自的许可证。

## 版权声明

《PTCG：可能是假的》是一款**非官方、非商业的粉丝向同人二创游戏**，仅供爱好者交流。宝可梦官方未参与本作的开发或发行。

宝可梦相关角色、卡牌插画、包装图等原作内容的版权归宝可梦及其相关权利人所有（© Pokémon / Nintendo / Creatures / GAME FREAK）。其他作品、商标及社区重绘素材的权利归各自权利人所有。标注来源不代表获得转载、改编或再分发许可。

**如有侵权，请联系我，我会及时删除相关内容。**
