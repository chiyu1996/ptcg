# 日版卡牌中文卡名

日文原名与存档保持不变，中文名称为额外备注。图鉴、收藏、开包、评级与详情共用 `chineseCardName`；图鉴与收藏也可搜寻中文名。只提供卡名，没有招式或效果翻译。未知名称在详情显示「中文名待补充」，不凭空猜译。

## 来源与匹配

- [PokéAPI 物种名称](https://github.com/PokeAPI/pokeapi/blob/master/data/v2/csv/pokemon_species_names.csv)：依物种 ID 连接日文与繁体中文，内附 1025 种物种名称。
- [TCGdex 日文卡名](https://api.tcgdex.net/v2/ja/cards)与[繁中卡名](https://api.tcgdex.net/v2/zh-tw/cards)：依共同卡牌 ID 建立候选，但不同地区的系列可能重排卡号，不能直接视为对应。建置脚本先用已知物种稽核整个系列，要求至少五笔吻合且零笔冲突才采用；相同日文名称对到多个中文名时排除。现有资料包含 32 个通过稽核系列、1673 个卡名。
- `src/data/card-name-overrides.json`：少量人工核对更正，个别保留来源。直接物种对应优先于地区卡号匹配；已知形态名和 ex／GX／VSTAR 等后缀另外处理。

这仍不是全历史卡名的完整翻译。新卡、特殊形态、宣传卡与地区差异可能需要补充；备注不代表招式或效果相同。

## 更新

需要网路存取来源，执行：

```powershell
node scripts/build-card-names.mjs
npm test
npm run build
```

脚本输出 `src/data/card-names.zh-tw.json`，保留来源网址及产生时间；人工更正档不会被覆写。可传入一个来源资料夹离线建置，里面需包含 `search-pokemonNames.txt`（物种 CSV）、`final-jaNames.txt`（日文卡牌 JSON）、`search-twCards.txt`（繁中卡牌 JSON）。
