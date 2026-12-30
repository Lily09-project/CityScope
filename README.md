# CityScope｜台灣居住環境評估平台

[![測試與部署](https://github.com/Lily09-project/CityScope/actions/workflows/pages.yml/badge.svg?branch=main)](https://github.com/Lily09-project/CityScope/actions/workflows/pages.yml)

想住在捷運旁，還是每天散步就能到公園？選出雙北的兩到四個地點，放入自己的月租或買房預算，看看哪些條件改變了排名。每項分數都能對回原始距離、權重和資料涵蓋範圍。

**[開啟生活圈地圖](https://lily09-project.github.io/CityScope/)**　·　[比較地點](https://lily09-project.github.io/CityScope/#/compare)　·　[3 分鐘 Demo 路線](#3-分鐘-demo-路線)　·　[來源與方法](docs/METHODS.md)

### v1.12.0 · 選址與入住成本

在「通勤」展開四個出發時段，可比較同一組起訖點並套用時段。雙人模式用綠框標出兩人都符合上限的候選住所，排除班距估算與缺值。地圖上的可達色格仍只代表當前起點。也可預覽兩人上限各加 10 分鐘後的排名。

展開「估算每月通勤時間與交通費」，分別輸入每月到班天數、票價與家庭月收入。在各住所的[租屋負擔與搬家試算](docs/screenshots/rental-plan.png)填入月租、押金、仲介及搬運費。租金負擔率為月租除以家庭月收入。入住現金包含可退押金，缺少金額時請依實際情況填寫，無支出才填零。選址報告包含所顯示的住所、目的地和試算結果，經列印視窗可另存 PDF。這些金額不會寫入分享連結。

在地圖圖層開啟機能熱力圖，查看每格 0.005 度內勾選圖層的公開點數，空白可能是資料不足。手機展開底部面板可直接切換住所。[比較頁](docs/screenshots/trade-offs.png)標示最高分與相對其他合格地點的強弱，並可試算預算增減 10% 或單項權重增加 10 後的排序。

> **v1.11.0**　新增雙人上限建議、公平排序、每月交通費、住所收藏和生活機能雷達圖。[完整更新](CHANGELOG.md) · [發布檢查與外部待驗](docs/RELEASE_CHECKLIST.md)
>
> [驗收範圍](docs/ACCEPTANCE.md) · [效能](docs/PERFORMANCE.md) · [後續清單](PLAN.md)

在「理想住所配對」選一個行政區與最多兩項偏好，再按「套用住所偏好」與「確認選址」。兩項偏好的權重為 70% 與 30%。雙人通勤卡片顯示各自的單程時間與差距。資料缺漏或使用班距估算時會顯示待確認。篩選後若無符合的住所，取消勾選即可查看各候選路線的原因。

在地圖切換公開地標，按「收藏住所」可保留最多四個公開地標。地圖以金色書籤標示已收藏的候選。從「住所收藏」選「比較收藏住所」會替換目前清單，重設價格與硬條件。這組清單與比較頁既有的整組收藏分開保存，私人落點和金額不加入清單。手機可按上一處、下一處切換。展開生活摘要可核對行政區住宅行情及落點周邊設施。

[雷達圖](docs/screenshots/nearby-radar.png)呈現未加權的捷運、單車、公園、餐飲指標。缺資料的軸不補零，分數旁另列共同有效項目的強弱。雙人通勤可按兩人時間差排序，仍須各自符合上限。時間條上的直線為個人上限。若沒有符合的住所，[建議上限](docs/screenshots/limit-suggestion.png)只採完整且非班距估算的路線，向上取整至分鐘，選擇兩人合計放寬最少的候選。按下套用才改變設定。

[月費試算](docs/screenshots/monthly-trip.png)以兩人各自通勤天數、往返各一趟及各自單程票價計算。可為不同住所另填票價，空白沿用共用值。完全未填不當成零元。回程按去程時間估算，未含票種折扣，費用不參與排名或分享。

| 桌機 · 大安森林公園周邊 | 手機 · 點選位置與查看設施 |
| --- | --- |
| ![地圖與距離明細](docs/screenshots/desktop.png) | ![手機地圖及生活圈清單](docs/screenshots/mobile.png) |

[查看深色模式](docs/screenshots/redesign-dark.png)。截圖未載入外部街道底圖，保留生活圈和設施標記。

| 頁面 | 可以做什麼 | 方法與限制 |
| --- | --- | --- |
| [探索地圖](https://lily09-project.github.io/CityScope/) | 看一個地點 500 公尺內的捷運、單車、公園與餐飲 | [生活圈計算](docs/METHODS.md) · [空間查詢](docs/SPATIAL.md) |
| [地點比較](https://lily09-project.github.io/CityScope/#/compare) | 並排二到四處，調整權重與必要條件，看每一分從哪裡來 | [計分示例](docs/SCORING.md) |
| [選址](https://lily09-project.github.io/CityScope/#/recommend) | 用一句話或表單列出條件，找出符合的格子，再看哪個條件最嚴 | [選址與助理](docs/ASSISTANT.md) |
| [居住](https://lily09-project.github.io/CityScope/#/living) | 比較各處每月總支出，查設施、空品、音量與車位 | [居住成本](docs/LIVING.md) · [音量](docs/NOISE.md) · [車位](docs/PARKING.md) |
| [區域探索](https://lily09-project.github.io/CityScope/#/areas) | 依行政區、類型或名稱找捷運出口、單車站、公園與格點，直接加入比較 | [新北涵蓋](docs/NEW_TAIPEI.md) |
| [通勤](https://lily09-project.github.io/CityScope/#/commute) | 比較步行、捷運與部分公車的逐段時間，估算每週負擔。另可試算桃園捷運機場線到雙北 | [通勤試辦](docs/COMMUTE.md) · [機場線](docs/TRANSIT.md) |
| [趨勢](https://lily09-project.github.io/CityScope/#/trends) | 比較 22 縣市 368 區的買賣與租金行情，查看每季登錄了多少、數字能不能信 | [全臺趨勢](docs/TRENDS.md) |
| [資料與方法](https://lily09-project.github.io/CityScope/#/data) | 查每個來源的日期、採用率與缺漏 | [來源](docs/SOURCES.md) |

| 趨勢 · 新北市淡水區 5 年買賣行情 | 居住 · 四處每月支出並排比較 |
| --- | --- |
| ![淡水區住宅大樓的成交單價走勢與新北市地圖](docs/screenshots/trends.png) | ![四個地點的每月支出表與通勤次數變化圖](docs/screenshots/costs-1440.png) |

右圖金額為試填範例，不是實際行情。

生活圈涵蓋臺北市 12 區與新北市 29 區。生活圈計分所用的官方快照中，新北捷運只有部分涵蓋，公園只有名錄，餐飲暫缺。資料日期見網站「資料與方法」。公園採代表點、捷運採出口、單車採站位，距離為直線公尺，通勤試辦另算路網。行政區住宅統計與個人價格分開呈現。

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
4. 在「選址」按「填入範例」，依序按「解析條件」「套用到表單」「確認選址」。往下看「05 條件敏感度」，找出哪一項上限擋下最多地點。
5. 在「居住」按「載入雙地範例」，拖曳「試試每月往返次數」。每月往返 14 日以內 A 較省，15 日起換成 B。
6. 在「趨勢」選新北市淡水區，交易類別改為買賣，看 5 年走勢。往下看「這些數字有多可靠」，了解最新一季為什麼不能直接看。

### 兩人一起找住所

1. 在[區域探索](https://lily09-project.github.io/CityScope/#/areas)選「板橋區」，依名稱或類別篩選「新北補充點位」，選取地點加入比較。補充點位來自 [OpenStreetMap](docs/NEW_TAIPEI.md#osm-補充點位)，生活圈計分沿用原有快照。
2. 在[居住](https://lily09-project.github.io/CityScope/#/living)的「附近設施」選醫院、超市或便利商店，切換半徑查看距離和最近五筆標記。
3. 到[通勤](https://lily09-project.github.io/CityScope/#/commute)開啟「雙人通勤選址」，加入候選住所，分別設定工作地點、出發時窗及單程上限。兩人都符合上限才列入排序，先比較較久的一程，再看兩人合計時間。缺路網或使用班距估算的行程列為待確認。

## 功能與限制

如果開啟網站時無法下載臺北市資料，按「重試」即可在原頁重新取得資料，保留目前的頁面與網址。

分享連結只會帶入公開地標與偏好。同一分頁開啟另一組分享會清空原本的私人價格、落點與條件。若地標失效、重複、超過四個，或快照及權重需要確認，先核對清單再決定是否繼續。找不到地標時可重新搜尋或主動開啟示範地點。

比較頁可列印報告，價格模式會先提醒報告含私人金額。資料與方法頁的[來源品質儀表板](docs/screenshots/quality.png)列出來源日期、採用率、無效比例，以及有住宅統計的行政區數。

| 功能 | 解讀 |
| --- | --- |
| 搜尋與附近設施 | 搜尋已收錄的地標、行政區或點地圖。地圖標記可切換捷運、YouBike、公園 |
| 生活圈 | 餐飲採 50 公尺格網，提供估計與上下界。登記地點可能已歇業 |
| 個人偏好 | 提供價格、捷運、單車、公園與餐飲五項權重，可設定預算和捷運距離上限 |
| 住宅背景 | 使用實價登錄發布批次，顯示同區同類住宅的樣本數及四分位數。單一門牌的實價、租金需另行確認 |
| 全臺趨勢 | 買賣有 20 季，租賃因官方欄位限制只有 12 季。每季滿 30 件才列價格，因此 368 區中有 134 區曾有價格。最新一季多數交易還沒登錄，預設先顯示到前一季 |
| 居住成本 | 只反映填入的金額與次數，不含搬家費、押金與修繕。離開頁面後清除 |
| 通勤 | 使用過去班表與步行路網試算，不是即時路況。涵蓋雙北試辦站點，另可試算桃園捷運機場線 22 站到雙北的站到站時間 |
| 分享與匯出 | 連結只含公開地標、權重、周邊模式及版本。CSV 預設排除私人價格，勾選後可附金額，始終省略自訂座標 |

手機可橫向捲動導覽列，按上一頁會回到原本看的位置。地圖聚焦後以方向鍵移動、Enter 加入中心點。比較頁依分數排序並解釋各地與首名的差距。可只收藏公開地標與偏好到此裝置，按「清除並重設」移除收藏與本次輸入。

瀏覽器在本機計算，私人金額與自訂位置不會上傳。查詢車位時只下載全市資料，不傳送選點。街道底圖會向 OpenStreetMap 請求可視範圍的圖磚，可在「圖層」關閉。地圖標示與署名遵循 [OSM 圖磚政策](https://operations.osmfoundation.org/policies/tiles/)。

## 評分範例

兩地租金均達預算，單車站距離均為 160 公尺，餐飲各 10 處。A 距捷運 300 公尺、公園 900 公尺；B 距捷運 900 公尺、公園 180 公尺。均衡權重下各 57 分。把 5 個百分點從捷運移至公園後，A 為 54.25，B 為 59.25。這組合成案例收錄於 [測試](tests/scoring.test.ts)。

## 技術架構

Python 清洗公開資料、轉換座標、聚合住宅與餐飲。React、Leaflet 和 TypeScript 在瀏覽器建立空間索引及計算分數。Vite 建置相對路徑的靜態網站，GitHub Actions 執行測試及 Pages 部署。

## 快速開始

根目錄使用 Node.js 24 及 pnpm 11.25.0。儲存庫已包含可直接使用的彙整快照。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

## 資料更新與測試

公園圖層可用[同步工具](sync_parks.py)更新。執行更新時比較 [park-data](https://github.com/Lily09-project/CityScope/blob/park-data/parks.json)、正式站與儲存庫，採用通過驗證且時間最新的公園圖層。滿七日後嘗試直接下載。個別來源下載失敗時，符合條件的圖層會沿用上一份有效資料，並標示圖層與日期。沒有可沿用的資料或整體快照未通過驗證時，保留目前的部署。資料頁可用快照識別碼核對同一程式版本下的不同資料批次。

```sh
pnpm test
pnpm build
pnpm exec playwright install chromium
node scripts/smoke.mjs
node scripts/startup.mjs
node scripts/region.mjs
```

Windows 瀏覽器測試使用已安裝的 Chrome。每個 PR 會跑完整測試，並比對合併前後的畫面、列出有變化的頁面。主分支通過測試後才部署。

v1.9.1 的測試環境與結果見[驗收紀錄](docs/ACCEPTANCE.md)。可指定 `BROWSER_CHANNEL=msedge` 重跑啟動及雙北測試。

若要重建資料，在獨立 Python 3.12 環境執行以下指令。

```sh
python -m pip install -r requirements.txt
python -m unittest discover -s tests
python pipeline.py
```

原始資料放在被忽略的 `.local/raw`。同一批次可用 `python pipeline.py --offline` 重算。GitHub Actions 每日臺北時間 06:17 觸發資料更新，實際啟動時間可能延後。本機不設排程。手動執行方式見[維運說明](docs/GITHUB_PAGES.md)。失敗時保留最後成功部署。

## 文件索引

[開發進度](docs/PROGRESS.md) · [效能基準](docs/PERFORMANCE.md) · [交通與資料研究](docs/TRANSPORT.md) · [捷運與公車班表](docs/TRANSIT.md) · [步行路網](docs/WALK.md) · [路線核對](docs/ROUTE_CHECK.md)

[介面設計](DESIGN.md) · [來源](docs/SOURCES.md) · [契約](docs/DATA_CONTRACT.md) · [架構](docs/ARCHITECTURE.md) · [部署](docs/GITHUB_PAGES.md) · [發布檢查](docs/RELEASE_CHECKLIST.md) · [貢獻](CONTRIBUTING.md) · [安全](SECURITY.md)

[產品與工程企劃](PLAN.md) · [方法及資料來源](docs/METHODS.md) · [測試與發布](docs/ACCEPTANCE.md) · [更新紀錄](CHANGELOG.md)

提交問題時請提供公開地標、瀏覽器、資料日期和重現步驟，請省略私人住址與金額。原始資料的授權及署名依各供應單位規定。
