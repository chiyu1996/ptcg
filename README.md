# PTCG：可能是假的

《PTCG：可能是假的》是一款以宝可梦集换式卡牌为题材的单人卡店经营模拟游戏。你在晴空镇的街角接手一间旧铺，既是店主，也是收藏家。

开店第一天，卖家带来一张喷火龙。店里的推荐价是 **¥281**，他只要 **¥129**。你已经摸到了抽屉里的钱，忽然觉得卡面有点不对劲。

**这张卡，是真的吗？**

![街角旧铺里，一名戴红头巾的卖家向店主出售喷火龙，推荐价 ¥281，对方只要 ¥129](docs/images/gameplay/counter.jpg)

[游玩指南](docs/project-guide.md) · [Windows 客户端](docs/windows-desktop.md)

## 单文件网页版

运行 `npm run build:html` 会生成 `release/PTCG-<版本>-single.html`，可以直接双击游玩，不需要启动服务器。基础资源与部分卡图已内置，其他卡图仍由 TCGdex 在线提供，首次展示时需要网络。

## 哔哩哔哩 Toy 网页包

运行 `npm run build:toy` 会生成供 Toy 上传的 `release/PTCG-<版本>-toy.zip`，同时保留解包目录 `release/PTCG-<版本>-toy/`。入口页与脚本、样式、图片均分开保存，上传入口小于 Toy 的 1 MiB 限制，压缩包小于 50 MiB。

运行 `npm run preview:toy` 会在 `http://127.0.0.1:5190/toy/preview/index.html` 按 Toy 的子路径方式预览。Toy 会把作品放在 `/toy/<slug>/` 下，页面、脚本和样式里的图片地址都必须使用相对路径；如果请求落到 `https://www.bilibilitoy.com/images/...`，说明用了普通站点根路径，会得到 404。`npm run test:toy` 会把 ZIP 直接放在模拟子路径下检查这类问题。

Toy 版把当前卡池的低清卡图与压缩后的场景素材放进包内，停用第三方卡图服务，并隐藏站外入口；高清图不进入 Toy 包。上传前需要开启访问者水印，或者为输入框接入官方安全检查。具体检查项见 [Toy 发布说明](docs/toy-publishing.md)。

## 游戏玩法

在柜台接待客人、验卡议价，也可以开包、整理收藏、送修或送评；打烊后去后街参加拍卖和福袋。赚来的钱继续用于进货、交租和搬迁，小店会从街角一路经营到顶层。

### 柜台交易

每位客人都有自己的预算、眼光和耐心。你可以收购、出售或替人寄售；卡是真是假，要自己翻面、放大、查证书。发现破绽可以当场指出，看走眼则会损失金钱和声誉。

| 检查卡面与品相 | 指出具体破绽 |
| :---: | :---: |
| ![检查卡牌正面与品相](docs/images/gameplay/inspection.jpg) | ![勾选假卡的印刷破绽](docs/images/gameplay/evidence.png) |

### 修复与制假

有瑕疵的卡可以送去修复或拆壳，结果不一定更好，留下的痕迹也可能在评级时被发现。往后还能委托制假：把假卡伪装得更像真卡，或做成虚假评级卡砖；看起来更值钱了，风险也更高。

| 委托修复 | 确认委托 |
| :---: | :---: |
| ![在工作室选择修复方式和师傅](docs/images/gameplay/workshop.jpg) | ![核对修复委托](docs/images/gameplay/commission.jpg) |

### 开包、收藏与评级

从卡包里追稀有卡，卖掉后仍会留在图鉴里。未评级卡可以送评，搏一张高分证书；漏看瑕疵、藏着修复痕迹或送出假卡，都会影响评级结果和收益。

| 拆开卡包 | 送评评级 |
| :---: | :---: |
| ![拆开卡包查看本包结果](docs/images/gameplay/reveal.jpg) | ![送评前检查卡面和估分](docs/images/gameplay/grade-desk.jpg) |

### 收卡与打烊之后

收藏家会发来求购帖。打烊后还能参加星光拍卖会、把卡送去主题送拍，或去秘宝福袋试试手气。行情和运气每天都在变化。

| 收卡求购 | 星光拍卖会 | 秘宝福袋 |
| :---: | :---: | :---: |
| ![收藏家发来的求购帖](docs/images/gameplay/collectors.jpg) | ![星光拍卖会现场](docs/images/gameplay/auction.jpg) | ![秘宝福袋奖池](docs/images/gameplay/blind.jpg) |

### 把店越开越大

交房租、搬去更大的店。新地点会带来更多客人和新生意，最终可以把街角旧铺开到豪华大厦顶层。

![店铺搬迁与升级路线](docs/images/gameplay/journey.jpg)

## 参考游戏

从整盒进货、拆包收藏到单卡销售，卡店的日常经营参考了《TCG 卡牌商店模拟器》（TCG Card Shop Simulator）。

《当铺人生 2》和《深空当铺：可能是偷的》启发了柜台上的讨价还价、对顾客心理的判断，以及拍卖时的竞价博弈。游戏里的卡圈新闻也取材于宝可梦卡牌收藏圈的趣闻。

## 数据与素材来源

| 内容 | 来源与用途 |
| --- | --- |
| 日版卡牌与卡图 | 大部分来自 [TCGdex](https://tcgdex.dev/)；M6 的资料与卡图由 TCGdex 和[宝可梦日本官方卡牌检索](https://www.pokemon-card.com/card-search/)共同提供。通过 [TCGCSV 收录的 TCGplayer 日版目录](https://tcgcsv.com/tcgplayer/85/23637/products) 核对卡号和稀有度。 |
| 中文卡名 | 物种名称来自 [PokéAPI](https://github.com/PokeAPI/pokeapi/blob/master/data/v2/csv/pokemon_species_names.csv)，卡名由 TCGdex 日文与繁中资料匹配，再结合人工校正生成。详见[中文卡名来源](docs/card-names.md)。 |
| 卡包价格 | 参考日版发行价、TCGplayer 历史价格与 [Exchange API](https://github.com/fawazahmed0/exchange-api) 的历史汇率，具体依据见[卡包价格说明](docs/pack-prices.md)。 |
| 卡背 | [日版卡背](https://github.com/arunbab996/pokemontcg/blob/bd11c3ebde5cc62a39fd0dd6e8047e2a6eca2de1/public/cardback-jp.jpg)和[国际版卡背](https://github.com/suenz001/ptcg-tw-sim/blob/main/src/lib/assets/pokemon-card-back.jpg)采用通用参考图。 |
| 人物立绘 | 标题人物、柜台顾客、店铺 NPC 与警员使用 GPT Image 2 生成；旧版 Pokémon Showdown 素材仅保留作历史对照。原始图集、提示词与逐项说明见[人物素材来源](public/characters/SOURCES.md)。 |

**游戏内的金额均为虚拟游戏币。** 单卡估值由稀有度、系列、人气和游戏内行情等因素决定。开包概率、卡牌磨损、真伪和评级结果均由游戏模拟，不能作为现实交易、鉴定或判断官方出卡概率的依据。

## 参与贡献

当前开放进货与开包的卡包均为日版。如果你想加入简中卡包或其他日版卡包，欢迎通过 [Issue](https://github.com/chiyu1996/ptcg/issues) 或 QQ 群（1074466976）反馈。也欢迎[提交 Pull Request](https://github.com/chiyu1996/ptcg/pulls)，分享更好的美术作品，一起把游戏做得更完善。

本地开发与验证请见[开发指南](docs/development.md)，调整剧情文案、卡价与评分可查阅[剧情与数值配置](docs/game-config.md)。

## 开源许可

本项目的原创代码及配套文档采用 [MIT 许可证](LICENSE)，允许使用、修改、分发和商用。所有副本或包含原作实质性部分的版本都须保留版权声明和许可声明。

MIT 许可证不涵盖第三方卡图、角色立绘、音频、商标或数据。使用这些内容时，请遵守各自的授权条款。第三方依赖沿用各自的许可证。

## 版权声明

《PTCG：可能是假的》是一款**非官方、非商业的粉丝向同人二创游戏**，仅供爱好者交流。宝可梦官方未参与本作的开发或发行。

宝可梦相关角色、卡牌插画、包装图等原作内容的版权归宝可梦及其相关权利人所有（© Pokémon / Nintendo / Creatures / GAME FREAK）。其他作品、商标及社区重绘素材的权利归各自权利人所有。标注来源不代表获得转载、改编或再分发许可。

**如有侵权，请联系我，我会及时删除相关内容。**
