# CityScope｜測試與發布

## 資料回退與分享相容

2026-12-26 Windows、Chrome。85 項 Node、27 項 Python 測試與 12 組瀏覽器操作通過。[對比檢查](../scripts/contrast.mjs) 以 axe-core 檢查 8 頁的深淺色與兩種寬度，含展開區塊與滑鼠停留狀態。

在隔離目錄以真實來源演練更新，未發布任何結果。

| 情境 | 結果 |
| --- | --- |
| 全部來源正常 | 更新完成，公園直接取得新資料 |
| 公園逾時 | 只沿用公園，標示 timeout，其他來源更新 |
| 公園與捷運逾時 | 沿用兩層並保留各自日期，版本防護通過 |
| 住宅其中一季逾時 | 四季整組沿用，其他來源更新 |
| 正式站快照取不到，捷運又逾時 | 停止更新 |
| 捷運已超過七天未更新 | 停止更新 |

正式站快照 fecd13279fe5baff 封存後還原逐位元組相同。以較舊快照模擬程式推送時，保留線上版本。

## 統一計畫驗收

78 項 Node、24 項 Python、Chrome 10 組通過。Edge、Firefox 通過選址、趨勢與通勤。20 筆步行、400 筆捷運、走廊 1,080 筆時段與方向已比對，六筆步行差異見 [路線紀錄](ROUTES131.md)。[既有自然排程](https://github.com/Lily09-project/CityScope/actions/runs/51883568325) 沿用 12 月 22 日公園快照，其他來源更新至 fecd13279fe5baff。未證實 GitHub 可直抓公園，沒有本機排程。真機、實搭、讀屏、瀏覽器模型與本次新排程待驗。

### 正式環境資料核對

[首次部署](https://github.com/Lily09-project/CityScope/actions/runs/51900988389) 使用 fecd13279fe5baff，公園 811 筆，沿用 2026-12-22 19:37 資料。車位於 12 月 26 日 13:10 有有效回應。正式站分享測例若沿用程式庫舊版 42ca4d3fd7a35319，會被版本保護擋下。scripts/spatial.mjs 在遠端驗收時改讀該站 spatial/index.json 和 newtaipei.json，本機測試仍使用固定輸入。新版四地測例三輪均完成，分片逾時、重試、底圖失敗與快速切換通過。

## v1.6.0 本機驗收

Node 46 項與 Python 23 項。Chrome 驗證選址、趨勢、車位、音量、居住、通勤、區域、空間、評分及基本操作。路線差異見 [路段追查](ROUTES131.md)。

原生 Safari、Android 和 iPhone 實機、NVDA、VoiceOver 及公開站內建語言模型另驗。補實地搭乘與步行、逐子類設施抽查、自然排程與公園直連追蹤、各路由引擎三輪乾淨建圖、淹水情境圖層、雙北以外的選址路網和跨市共同評分。停車與環境音量限臺北市。

模型測試限本機合成題。公開頁面只嘗試已就緒的瀏覽器模型，模型不可用時可用規則或表單。僅本機開發網址可在確認後使用 Ollama。詳見 [助理評測](ASSISTANT.md)。

## 1.0.2 前端

10 項 Node 測試、型別檢查及正式建置通過。[分享測試](../tests/share.test.ts) 涵蓋一般導覽、失效與私人位置、重複地標、順序、上限、版本及權重。Chrome 在 375、768、1440 px 通過同頁切換、私人價格清除、全數失效、重搜、分享重整、四地比較及品質儀表板操作。詳見 [Playwright 腳本](../scripts/smoke.mjs)。

## 1.0.1

公園獨立同步首次發布 [f785bd3](https://github.com/Lily09-project/CityScope/commit/f785bd34e3b29255d7b598f53b5f627ed84d1cc1)，擷取時間 2026-12-22 19:35:09（臺北）。手動更新成功讀取 811 筆已清理點位。雲端強制直連仍可能失敗。[整合驗證](https://github.com/Lily09-project/CityScope/actions/runs/51047698096) 已讀取 19:37:29 的新版公園資料，與 park-data 提交 3681a7a 的 811 筆內容逐一相符。

2026-12-22 19:30（臺北）本機由官方 API 取得 812 筆公園資料，採用 811 筆。7 項 Python 測試含輸出欄位限制、連線中斷、第二次成功、七日邊界、拒絕過期與缺列快照。7 項 TypeScript 測試通過。雲端每次是否直接更新以 [Actions](https://github.com/Lily09-project/CityScope/actions/workflows/pages.yml) 的 Park layer 紀錄為準。

[企劃驗收表](../PLAN.md#9-驗收與測試) · [工作流程](../.github/workflows/pages.yml)

| 位置 | 覆蓋項目 |
| --- | --- |
| tests/scoring.test.ts | S01、S02、G01～G03 的核心案例。手算、權重、100 點全掃描對照、500 公尺邊界 |
| scripts/smoke.mjs | 桌機 1440 × 900、觸控模擬 375 × 844、平板 768 × 1024。載入、搜尋、三地比較、綠地偏好、租金、行政區及重整 |
| pipeline.py | 12 區、來源列數及異常比例，公開快照以暫存檔完整寫入後替換 |
| Pages | 部署後檢查 version.txt 與提交一致。可用 node scripts/smoke.mjs https://lily09-project.github.io/CityScope/ 複驗 |

v0.1.0 的四項核心測試通過。[首次部署紀錄](https://github.com/Lily09-project/CityScope/actions/runs/51017567873)使用儲存庫快照。正式站已通過桌機與手機尺寸的 Chrome 操作測試。

主分支推送使用已提交的快照。手動執行會抓取新資料，僅更新部署產物。更新後若需要保留特定日期的快照，請另存公開 JSON 和雜湊。回退時以已驗證的程式與快照建立還原提交，通過測試再部署。

發行前另需驗證實機效能、跨期交易修正、手動回退與資料覆蓋。每次修改應同步 README、方法、測試與截圖，詳細規則見企劃第 11 章。

## 1.0.0 測試結果

已在隔離目錄從 fe2844a 還原前版，完成型別檢查、建置、桌機與手機尺寸操作，未覆蓋正式站。首次雲端手動更新遇到公園 API 連線逾時，未部署失敗批次。其後加入第 4 個 Python 案例，確認僅公園網路錯誤可沿用同版圖層，原始日期及摘要不變。

| 項目 | 紀錄 |
| --- | --- |
| D01～D03 | [管線測試](../tests/test_pipeline.py) 3 項通過。逾時、空回應與欄位變更，跨季覆蓋、車位分離、9／10／29／30 筆邊界及同批重跑。實際原始檔離線重建涵蓋 12 區 |
| G01～G03、S01～S03 | [基準](../tests/scoring.test.ts) 與 [補充測試](../tests/release.test.ts) 共 7 項通過。100 點全掃描，三區各抽 10 個公開地標做程式核對。尚未進行 30 點獨立人工查核 |
| U01～U03 | [操作腳本](../scripts/smoke.mjs) 在 1440、768、375 px 搜尋、分享重載、鍵盤加入第四點、價格排除、收藏與重設。四地頁通過橫向溢出檢查 |
| P01、P02 | i7-13700KF，Chrome 159.0.8154.113，1440×900，全新瀏覽器環境，2026-12-22 快照。首屏同源子資源 encodedBodySize 273,101 bytes，HTML 建置 gzip 約 400 bytes，未計外部圖磚。100 次地圖互動含替換與兩次畫面回呼，P95 63.0 ms，四地切換偏好 P95 63.4 ms。設定 BENCH=1 執行操作腳本可重測 |
| R01、R02、M01 | 見 [部署程序](GITHUB_PAGES.md) 與 [發布檢查](RELEASE_CHECKLIST.md)。上線時以對應 Actions 紀錄核對，不以本機測試替代正式站結果 |

## 1.0.3 介面回歸

建置後執行 `node scripts/layout.mjs` 及 `node scripts/smoke.mjs`。Chrome 159 檢查 320、375、390、430、768、1024、1366、1440、1920 px。切換三種版面，確認圖層、地圖中心與鍵盤焦點。 三種視窗切換深色後重載，確認保留偏好並可回到淺色。

另執行 `node scripts/routes.mjs`，逐一檢查上述九種尺寸的探索、比較、推薦與資料頁，合計 36 組。地圖操作腳本另採 320、375、430、600、760、768、1024、1440、1920 px，每個寬度測三種版面。

2026-12-23 在隔離目錄執行 `python pipeline.py --published --reuse-parks` 與 schedule 模式的 snapshot_guard.py。正式快照 42ca4d3fd7a35319 通過更新檢查，候選快照 0c048cfc526af9eb 未發布。沿用 2026-12-22 19:37 的公園圖層。首次 GitHub 排程與公園重新直連仍待驗證。

## 1.0.4

本機用正式站快照執行 ZIP 封存、隔離解壓與內容比對，SHA-256 為 2188b72a9f09ce42e1b64718db6ed40b566ca9829568db0409404843d50fddd5。重新抓取官方資料後候選 26717cc904bea837 通過日期與筆數檢查。10 項 Python 測試含封存損壞、筆數下降、季度或行政區缺漏、來源摘要不符、公園逾時與日期倒退。定期更新結果須另看 Actions 的 schedule 紀錄。

## 1.1.0

14 項 Node 與 14 項 Python 測試。索引和全掃描比對 108 個點與三種半徑，含邊界與重複出口，查詢 P95 約 0.30 ms。板橋、永和及基隆邊界分區測試通過。

`node scripts/region.mjs` 在 1440 與 375 寬度驗證模糊搜尋、板橋選點、不同半徑、新北缺漏提示、手動預算與單車排名、29 區涵蓋表，以及新北快照失敗時恢復臺北查詢。實體裝置與讀屏仍待驗。

## v1.1.1

Python 14 項、Node 21 項、36 組路由及 27 組版面通過。見[跨市與分區](SPATIAL.md)、[Chrome 和 Edge 報告驗證](SCORING.md)。未實測 Firefox、Safari、讀屏或實體手機。

## v1.2.0

Python 14 項與 Node 31 項通過。Chrome、Edge 驗證[跨河與轉乘試辦](COMMUTE.md)、九種寬度、鍵盤格心、四地三目的地、公開 CSV、同頁分享、過期連結、私人落點、損壞路網及重試。另跑既有 smoke、region、scoring、spatial、routes、layout、cold。未實測 Firefox、Safari、讀屏、真機與現場搭乘。

## v1.3.0

Python 17 項、Node 33 項、九種寬度。Chrome、Edge、Playwright Firefox 測試成本、隱私、失敗重試，Mozilla Firefox 162.0.2 重測正式站及本機通勤，本機另驗月費。未完成項目見[交叉驗證](ROUTE_CHECK.md)。 [細節與驗收範圍](LIVING.md)

[Safari 測試](https://github.com/Lily09-project/CityScope/actions/runs/51388391281)獨立列管，未經實測的操作移至下一版。GitHub Linux 直連公園 API 發生 ConnectTimeout，本機回應 812 筆。本版沿用既有快照和故障回退。

本版只交付已有測試證據的範圍。下一版補驗 真機、NVDA 與 VoiceOver、公共路段現勘與實際搭乘、其餘五組步行差異、動態車位、噪音與淹水圖資、各市逐層抽查及 GitHub 自然排程驗證。
