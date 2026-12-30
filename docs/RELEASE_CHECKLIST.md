# CityScope 發布檢查

## v1.12.0

- [x] C01～C04　四時段、不同到班天數、零天、租金負擔率、押金與搬家試算。
- [x] C05～C08　機能圖層、雙人合格點、優缺點與排名試算。雙人交集限已計算候選點。
- [x] C09～C12　資訊卡、比較頁與手機切換。Chrome 列印模式可產生 PDF 並隱藏輸入欄。
- [x] 正式建置、126 項 Node、35 項 Python 測試、9 種尺寸、48 組無障礙及對比檢查、通勤效能與既有流程。新增 `node scripts/round24.mjs` 覆蓋 1280、375、320 像素。
- [ ] X01～X03、X05、X06 沿用下方外部待驗清單。

## v1.11.0

- [x] C01～C06　上限建議及套用、公平排序、月費、住所收藏與比較。重測估算和無路網排除、票價覆寫與清空、重載及私人落點排除。
- [x] C07～C12　收藏標記、雷達圖、上限線、區域摘要、排名說明與手機切換。核對缺少資料時的註記和 320 像素截圖。
- [x] U01～U06　更新焦點、動態效果、載入及重試提示與操作說明。確認冷啟動、延遲載入、儲存與復原。
- [x] 正式建置、124 項 Node 測試、35 項 Python 測試、9 種尺寸、12 個畫面各 4 組 axe 與對比檢查。重測導覽、地圖、通勤、停車、噪音、推薦、趨勢、區域、評分、居住及啟動。
- [x] 通勤、選址及步行效能測試完成。步行矩陣十萬筆中兩個偏移點共 200 筆無法接入，依[步行測試規格](WALK.md)保留缺值。
- [x] 更新 README、更新紀錄及[月費截圖](screenshots/monthly-trip.png)。
- [ ] 外部驗收 X01～X03、X05、X06 保留待驗。設備及紀錄要求見 [v1.10.0](#v1100)。

## v1.10.4

- [x] 本機型別檢查、正式建置與 121 項 Node 測試通過。
- [x] 使用 `node scripts/next-version.mjs` 驗證桌機與手機寬度。確認上限前後一秒、剛好達上限、班距估算和缺路網。重測雙人篩選、取消篩選及切回一般通勤。
- [x] 通過 9 種視窗尺寸的版面檢查。新增區塊另測 320、375、1280 像素的深淺色模式，6 組均無水平溢位或 axe 違規。
- [x] 11 個畫面或狀態在兩種寬度與深淺色模式下共 44 組 axe 與對比檢查通過。
- [x] 更新 README、版本號與更新紀錄。
- [ ] 外部驗收 X01～X03、X05、X06 保留待驗。設備及紀錄要求見 [v1.10.0](#v1100)。

部署以 [GitHub Actions](https://github.com/Lily09-project/CityScope/actions/workflows/pages.yml?query=branch%3Amain) 與[正式站版本檔](https://lily09-project.github.io/CityScope/version.txt)為準。

## v1.10.3

- [x] 深藍導覽列標示目前頁面，城市天際線串起地圖和各分析頁。生活圈統計、地點比較、通勤與選址表單採用一致的分區與選取提示。
- [x] 本機型別檢查、正式建置與 121 項 Node 測試通過。
- [x] 9 種視窗尺寸通過版面檢查。桌機、平板及手機模擬操作通過，並重跑 `scripts/next-version.mjs`。
- [x] 11 個畫面或狀態在兩種寬度與深淺色模式下共 44 組 axe 與對比檢查通過。
- [x] 更新 README、桌機及手機截圖、深色模式預覽與更新紀錄。
- [ ] 外部驗收 X01～X03、X05、X06 保留待驗。設備及紀錄要求見 [v1.10.0](#v1100)。

部署以 [GitHub Actions](https://github.com/Lily09-project/CityScope/actions/workflows/pages.yml?query=branch%3Amain) 與[正式站版本檔](https://lily09-project.github.io/CityScope/version.txt)為準。

## v1.10.2

- [x] 本機型別檢查、建置及 121 項 Node 測試通過。
- [x] 在桌機與手機寬度確認雙人通勤篩選、零結果提示及取消篩選，並重跑住所配對與一般通勤流程。
- [x] 更新 README 與更新紀錄。使用 `node scripts/next-version.mjs` 重跑新增流程。
- [ ] 外部驗收 X01～X03、X05、X06 保留待驗。設備及紀錄要求見 [v1.10.0](#v1100)。

部署以 [GitHub Actions](https://github.com/Lily09-project/CityScope/actions/workflows/pages.yml?query=branch%3Amain) 與[正式站版本檔](https://lily09-project.github.io/CityScope/version.txt)為準。

## v1.10.1

- [x] 本機型別檢查、正式建置及 121 項 Node 測試通過。
- [x] 在 1440 與 375 像素寬度驗證住所偏好問答、套用條件並產出候選清單。確認雙人通勤卡片、時間圖、地圖標記與切回一般模式。
- [x] 原有新北補充點位、居住設施與雙人通勤排序回歸通過。更新 README 與更新紀錄。
- [ ] 外部驗收 X01～X03、X05、X06 繼續待驗。設備及紀錄要求見 [v1.10.0](#v1100)。

PR 通過後合併，由 [main 發布工作流程](https://github.com/Lily09-project/CityScope/actions/workflows/pages.yml?query=branch%3Amain) 部署。核對部署工作與[正式站版本檔](https://lily09-project.github.io/CityScope/version.txt)的 SHA。

## v1.10.0

### 本機驗收

- [x] 完成型別檢查、正式建置、121 項 Node 測試及 35 項 Python 測試。44 組頁面、布景和寬度組合通過無障礙與對比檢查。
- [x] 同一原檔重建後雜湊一致。核對新北 29 區 7,927 筆補充點位及雙北 41 區 9,295 筆居住設施的識別碼與行政區。
- [x] 在 1440 與 375 像素寬度驗證補充點位下載失敗後重試、按類別查詢、空結果及加入比較。確認醫院、超市、便利商店皆可選取。
- [x] 雙人通勤測試涵蓋排序、單程上限、超時、估算、缺路網與切回一般模式。
- [x] 更新 README 和更新紀錄。新增功能可在建置後執行 `node scripts/next-version.mjs` 重測。

### 部署核對

以 [main 的發布工作流程](https://github.com/Lily09-project/CityScope/actions/workflows/pages.yml?query=branch%3Amain) 中相同提交的建置和部署結果為準。部署工作會核對[正式站版本檔](https://lily09-project.github.io/CityScope/version.txt)與提交 SHA。回退基準為 [v1.9.1](https://github.com/Lily09-project/CityScope/releases/tag/v1.9.1)。

### 外部驗收待驗

- [ ] X01 以 iPhone Safari、Android Chrome 和 macOS Safari 記錄主要流程、切換分頁及錯誤復原。
- [ ] X02 以 NVDA 和 VoiceOver 驗證操作提示、焦點返回和讀出內容，附轉錄或錄音。
- [ ] X03 在支援內建語言模型的 Chrome 實測解析、確認、取消與無效輸出，附模型狀態及操作紀錄。
- [ ] X05 雙北 41 區各現勘 10 個公開點位，共 410 筆，附座標、日期、來源版本及差異紀錄。
- [ ] X06 核對 6 筆步行差異並實搭代表路線，附出入口、候車與轉乘時間、班表版本及實際到達時間。

## v1.9.1 穩定版

- [x] 本機回歸涵蓋資料管線、更新回退、搜尋、比較、選址、通勤、居住、趨勢與分享。另補驗 66 個畫面組合與 4 個 Chromium 200% 縮放及鍵盤案例。
- [x] 以鎖定版本安裝，完成型別檢查、建置和 GitHub Actions 驗收。[正式 CI](https://github.com/Lily09-project/CityScope/actions/runs/52141070146)
- [x] 核對 README、更新紀錄、驗收紀錄及展示截圖。
- [x] 正式站提交為 `d180d7f`。隔離重建前版程式與快照通過，已核對正式資料顯示與來源。[Release](https://github.com/Lily09-project/CityScope/releases/tag/v1.9.1)

需要另備測試環境的項目包括原生 Safari、iPhone 與 Android 實機、NVDA／VoiceOver、實際步行與搭乘及支援內建語言模型的瀏覽器。實測結果記入 [驗收紀錄](ACCEPTANCE.md)。

## v1.1.0 歷史紀錄

[首頁](../README.md) · [測試證據](ACCEPTANCE.md) · [雲端執行紀錄](https://github.com/Lily09-project/CityScope/actions/workflows/pages.yml)

- [x] 本機型別檢查、核心測試、建置、桌機及兩種窄螢幕操作。
- [x] 更新方法、截圖、版本及已知限制。
- [x] 交易清洗、失敗批次保護、價格隱私及四地分數。
- [ ] 每區十個地點的人工現場核對。自動抽樣另列。

每次發行均須核對對應提交的雲端狀態和 [Pages](GITHUB_PAGES.md) 版本檔。

## v1.3.0

重新抽查各市每層來源、核對 41 區覆蓋差異，跑 living、routes、commute 和既有回歸。確認正式版本、授權、隱私、讀屏、Safari、真機與現勘報告。 [細節與驗收範圍](LIVING.md)
