# CityScope｜台灣居住環境評估平台

[![測試與部署](https://github.com/Lily09-project/CityScope/actions/workflows/pages.yml/badge.svg?branch=main)](https://github.com/Lily09-project/CityScope/actions/workflows/pages.yml)

想住在捷運旁，還是每天散步就能到公園？選出雙北的兩到四個地點，放入自己的月租或買房預算，看看哪些條件改變了排名。每項分數都能對回原始距離、權重和資料涵蓋範圍。

**[開啟生活圈地圖](https://lily09-project.github.io/CityScope/)**　·　[比較地點](https://lily09-project.github.io/CityScope/#/compare)　·　[3 分鐘 Demo 路線](#3-分鐘-demo-路線)　·　[來源與方法](docs/METHODS.md)

> **v1.8.0**　買賣行情拉長到 5 年，並標示每季的登錄完整度。居住成本可並排比較二到四處，選址會指出哪個條件擋下最多地點。手機操作、載入速度與深色模式也一併改善。[完整更新](CHANGELOG.md)
>
> [驗收範圍](docs/ACCEPTANCE.md) · [效能](docs/PERFORMANCE.md) · [後續清單](PLAN.md)

| 桌機 · 大安森林公園周邊 | 手機 · 點選位置與查看設施 |
| --- | --- |
| ![地圖與距離明細](docs/screenshots/desktop.png) | ![手機地圖及生活圈清單](docs/screenshots/mobile.png) |

| 頁面 | 可以做什麼 | 方法與限制 |
| --- | --- | --- |
| [探索地圖](https://lily09-project.github.io/CityScope/) | 看一個地點 500 公尺內的捷運、單車、公園與餐飲 | [生活圈計算](docs/METHODS.md) · [空間查詢](docs/SPATIAL.md) |
| [地點比較](https://lily09-project.github.io/CityScope/#/compare) | 並排二到四處，調整權重與必要條件，看每一分從哪裡來 | [計分示例](docs/SCORING.md) |
| [選址](https://lily09-project.github.io/CityScope/#/recommend) | 用一句話或表單列出條件，找出符合的格子，再看哪個條件最嚴 | [選址與助理](docs/ASSISTANT.md) |
| [居住](https://lily09-project.github.io/CityScope/#/living) | 比較各處每月總支出，查設施、空品、音量與車位 | [居住成本](docs/LIVING.md) · [音量](docs/NOISE.md) · [車位](docs/PARKING.md) |
| [通勤](https://lily09-project.github.io/CityScope/#/commute) | 比較步行、捷運與部分公車的逐段時間，估算每週負擔 | [通勤試辦](docs/COMMUTE.md) |
| [趨勢](https://lily09-project.github.io/CityScope/#/trends) | 比較 22 縣市 368 區的買賣與租金行情 | [全臺趨勢](docs/TRENDS.md) |

生活圈涵蓋臺北市 12 區與新北市 29 區，各欄位範圍不同：新北捷運只有部分涵蓋，公園只有名錄，餐飲暫缺。資料日期見網站「資料與方法」。公園採代表點、捷運採出口、單車採站位，距離為直線公尺，通勤試辦另算路網。行政區住宅統計與個人價格分開呈現。

## 目錄

- [3 分鐘 Demo 路線](#3-分鐘-demo-路線)
- [功能與限制](#功能與限制)
- [評分範例](#評分範例)
- [技術架構](#技術架構)
- [快速開始](#快速開始)
- [資料更新與測試](#資料更新與測試)
- [文件索引](#文件索引)

## 3 分鐘 Demo 路線

1. 在「探索地圖」切換大安森林公園與中山站出口 1。藍色虛線圈代表 500 公尺。展開行政區行情，查看各房型的交易件數與中位數。
2. 搜尋「台北車站」，選一個出口加入比較。也可以點地圖自訂位置。已有四個地點時會先讓你選擇替換對象。
3. 在「地點比較」切換通勤、綠地與均衡，向下查看各項分數貢獻。改成租屋月租並輸入價格，試著打開硬預算條件。
4. 在「區域探索」選擇行政區及格網，觀察靠近市界時哪些資料退出評分。使用分享功能前會先提示省略的項目。

## 功能與限制

分享連結只會帶入公開地標與偏好。同一分頁開啟另一組分享會清空原本的私人價格、落點與條件。若地標失效、重複、超過四個，或快照及權重需要確認，先核對清單再決定是否繼續。找不到地標時可重新搜尋或主動開啟示範地點。

比較頁可列印報告，價格模式會先提醒報告含私人金額。資料與方法頁的[來源品質儀表板](docs/screenshots/quality.png)列出來源日期、採用率、無效比例，以及有住宅統計的行政區數。

| 功能 | 解讀 |
| --- | --- |
| 搜尋與附近設施 | 搜尋已收錄的地標、行政區或點地圖。地圖標記可切換捷運、YouBike、公園 |
| 生活圈 | 餐飲採 50 公尺格網，提供估計與上下界。登記地點可能已歇業 |
| 個人偏好 | 提供價格、捷運、單車、公園與餐飲五項權重，可設定預算和捷運距離上限 |
| 住宅背景 | 使用實價登錄發布批次，顯示同區同類住宅的樣本數及四分位數。單一門牌的實價、租金需另行確認 |
| 分享與匯出 | 連結只含公開地標、權重、周邊模式及版本。CSV 預設排除私人價格，勾選後可附金額，始終省略自訂座標 |

地圖聚焦後以方向鍵移動、Enter 加入中心點。比較頁依分數排序並解釋各地與首名的差距。可只收藏公開地標與偏好到此裝置，按「清除並重設」移除收藏與本次輸入。

瀏覽器在本機計算。街道底圖會向 OpenStreetMap 請求可視範圍的圖磚，可在「圖層」關閉。地圖標示與署名遵循 [OSM 圖磚政策](https://operations.osmfoundation.org/policies/tiles/)。

## 評分範例

兩地租金均達預算，單車站距離均為 160 公尺，餐飲各 10 處。A 距捷運 300 公尺、公園 900 公尺；B 距捷運 900 公尺、公園 180 公尺。均衡權重下各 57 分。把 5 個百分點從捷運移至公園後，A 為 54.25，B 為 59.25。這組合成案例收錄於 [測試](tests/scoring.test.ts)。

## 技術架構

Python 清洗公開資料、轉換座標、聚合住宅與餐飲。React、Leaflet、TypeScript 和 proj4 在瀏覽器建立空間索引及計算分數。Vite 建置相對路徑的靜態網站，GitHub Actions 執行測試及 Pages 部署。

## 快速開始

根目錄使用 Node.js 24 及 pnpm 11.25.0。儲存庫已包含可直接使用的彙整快照。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

## 資料更新與測試

公園圖層由[同步工具](sync_parks.py)手動更新。執行更新時比較 [park-data](https://github.com/Lily09-project/CityScope/blob/park-data/parks.json)、正式站與儲存庫，採用通過驗證且時間最新的公園圖層。滿七日後嘗試直接下載，連線失敗時保留原始日期並提示。其他來源異常或格式錯誤會中止發布。資料頁可用快照識別碼核對同一程式版本下的不同資料批次。

```sh
pnpm test
pnpm build
pnpm exec playwright install chromium
node scripts/smoke.mjs
```

Windows 瀏覽器測試使用已安裝的 Chrome。若要重建資料，在獨立 Python 3.12 環境執行以下指令。

```sh
python -m pip install -r requirements.txt
python -m unittest discover -s tests
python pipeline.py
```

原始資料放在被忽略的 `.local/raw`。同一批次可用 `python pipeline.py --offline` 重算。GitHub Actions 每日臺北時間 06:17 觸發資料更新，實際啟動時間可能延後。本機不設排程。手動執行方式見[維運說明](docs/GITHUB_PAGES.md)。失敗時保留最後成功部署。

## 文件索引

[開發進度](docs/PROGRESS.md) · [效能基準](docs/PERFORMANCE.md) · [交通與資料研究](docs/TRANSPORT.md)

[介面設計](DESIGN.md) · [來源](docs/SOURCES.md) · [契約](docs/DATA_CONTRACT.md) · [架構](docs/ARCHITECTURE.md) · [部署](docs/GITHUB_PAGES.md) · [發布檢查](docs/RELEASE_CHECKLIST.md) · [貢獻](CONTRIBUTING.md) · [安全](SECURITY.md)

[產品與工程企劃](PLAN.md) · [方法及資料來源](docs/METHODS.md) · [測試與發布](docs/ACCEPTANCE.md) · [更新紀錄](CHANGELOG.md)

提交問題時請提供公開地標、瀏覽器、資料日期和重現步驟，請省略私人住址與金額。原始資料的授權及署名依各供應單位規定。
