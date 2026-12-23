# CityScope 接續紀錄

基準為 [v1.0.1](https://github.com/Lily09-project/CityScope/tree/v1.0.1)。本輪目標 v1.0.2，完整範圍與相依關係見[工作清單](../PLAN.md)。以 [Actions](https://github.com/Lily09-project/CityScope/actions) 的部署結果及正式站 version.txt 核對實際發布版本。

## 本輪驗收

修正失效、重複及同頁切換分享連結的行為。分享只接受公開地標，先確認權重。資料品質頁揭露快照與各來源狀態，列印比較時保留條件。每日更新僅在 GitHub 執行，依[維運說明](GITHUB_PAGES.md)核對首次定時結果及公園日期。10 項 Node 測試與 8 項 Python 測試通過。

本機通過 pnpm build、node scripts/layout.mjs 九種寬度及 node scripts/smoke.mjs 三種視窗。Chrome 模擬視窗仍須補真機與 Safari 測試。見[驗收案例](ACCEPTANCE.md)及[手機畫面](screenshots/mobile.png)。

## v1.0.3 優先順序

1. 分離 main.tsx 的地圖生命週期和查詢狀態，以返回、重新載入與分享切換驗證圖層無殘留。
2. 用歷史快照演練定期更新失敗與復原，核對各來源日期及採用筆數。
3. [新北與交通來源調查](TRANSPORT.md)尚未接入。先核對授權與跨河樣本，再展示通勤結果。
