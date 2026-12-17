# 日版卡牌中文卡名

日文原名與存檔保持不變，中文名稱為額外備註。圖鑑、收藏、開包、評級與詳情共用 `chineseCardName`；圖鑑與收藏也可搜尋中文名。只提供卡名，沒有招式或效果翻譯。未知名稱在詳情顯示「中文名待補充」，不憑空猜譯。

## 來源與匹配

- [PokéAPI 物種名稱](https://github.com/PokeAPI/pokeapi/blob/master/data/v2/csv/pokemon_species_names.csv)：依物種 ID 連接日文與繁體中文，內附 1025 種物種名稱。
- [TCGdex 日文卡名](https://api.tcgdex.net/v2/ja/cards)與[繁中卡名](https://api.tcgdex.net/v2/zh-tw/cards)：依共同卡牌 ID 建立候選，但不同地區的系列可能重排卡號，不能直接視為對應。建置腳本先用已知物種稽核整個系列，要求至少五筆吻合且零筆衝突才採用；相同日文名稱對到多個中文名時排除。現有資料包含 32 個通過稽核系列、1673 個卡名。
- `src/data/card-name-overrides.json`：少量人工核對更正，個別保留來源。直接物種對應優先於地區卡號匹配；已知形態名和 ex／GX／VSTAR 等後綴另外處理。

這仍不是全歷史卡名的完整翻譯。新卡、特殊形態、宣傳卡與地區差異可能需要補充；備註不代表招式或效果相同。

## 更新

需要網路存取來源，執行：

```powershell
node scripts/build-card-names.mjs
npm test
npm run build
```

腳本輸出 `src/data/card-names.zh-tw.json`，保留來源網址及產生時間；人工更正檔不會被覆寫。可傳入一個來源資料夾離線建置，裡面需包含 `search-pokemonNames.txt`（物種 CSV）、`final-jaNames.txt`（日文卡牌 JSON）、`search-twCards.txt`（繁中卡牌 JSON）。
