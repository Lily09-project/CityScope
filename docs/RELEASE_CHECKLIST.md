# CityScope v1.9.1 發布檢查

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
