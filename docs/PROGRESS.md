# CityScope 接續紀錄

## 統一計畫

選址可預覽通勤延長五分鐘的差異並復原。趨勢擴至 22 縣市，分開標示缺檔、件數與可比季度。雙北新增捷運走廊核對，公園更新顯示回退原因。 開發分支 develop/unified，通過候選驗收後快轉 main。回退使用 git revert 還原功能提交後重跑 Pages，保留已驗證的舊資料或舊存檔。

## v1.6.0

本次依確認範圍合併發行。v1.3.1 僅有候選分支，v1.4 與 v1.5 的階段成果併入 v1.6.0。 在[選址](https://lily09-project.github.io/CityScope/#/recommend)套用需求，核對候選格心與缺漏。從[趨勢](https://lily09-project.github.io/CityScope/#/trends)比較六都行情，或在[居住](https://lily09-project.github.io/CityScope/#/living)查臺北市車位與音量。

原生 Safari、Android 和 iPhone 實機、NVDA、VoiceOver 及公開站內建語言模型另驗。補實地搭乘與步行、逐子類設施抽查、自然排程與公園直連追蹤、各路由引擎三輪乾淨建圖、淹水情境圖層、雙北以外的選址路網和跨市共同評分。停車與環境音量限臺北市。

基準為 [v1.0.1](https://github.com/Lily09-project/CityScope/tree/v1.0.1)。目前進度 v1.1.0，完整範圍與相依關係見[工作清單](../PLAN.md)。以 [Actions](https://github.com/Lily09-project/CityScope/actions) 的部署結果及正式站 version.txt 核對實際發布版本。

## v1.0.4

執行 10 項 Python 測試，隔離還原正式快照 42ca4d3fd7a35319，更新候選 26717cc904bea837 通過且未發布。臺北的公園沿用 2026-12-22 19:37 資料。GitHub 排程尚未到首次觸發時刻。接下來驗證手機抽屜、搜尋、三種半徑與新北資料。

以下保留早期版本的工作紀錄。

## v1.0.2 驗收

修正失效、重複及同頁切換分享連結的行為。分享只接受公開地標，先確認權重。資料品質頁揭露快照與各來源狀態，列印比較時保留條件。每日更新僅在 GitHub 執行，依[維運說明](GITHUB_PAGES.md)核對首次定時結果及公園日期。10 項 Node 測試與 8 項 Python 測試通過。

本機通過 pnpm build、node scripts/layout.mjs 九種寬度及 node scripts/smoke.mjs 三種視窗。Chrome 模擬視窗仍須補真機與 Safari 測試。見[驗收案例](ACCEPTANCE.md)及[手機畫面](screenshots/mobile.png)。

## v1.0.3 已實作

探索頁可切換地圖、資訊與並列模式。鍵盤可選地標，關閉圖層時焦點回到按鈕。修正換頁時 Canvas 在地圖移除後仍重繪的錯誤。 深淺色切換與重載、九種尺寸測試通過。見[截圖](screenshots/dark.png)和 [v1.0.2 部署紀錄](https://github.com/Lily09-project/CityScope/actions/runs/51218697965)。

## 尚待處理

手機底部抽屜、搜尋容錯與圖例控制尚未完成。

1. 分離 main.tsx 的地圖生命週期和查詢狀態，以返回、重新載入與分享切換驗證圖層無殘留。
2. 用歷史快照演練定期更新失敗與復原，核對各來源日期及採用筆數。
3. [新北與交通來源調查](TRANSPORT.md)尚未接入。先核對授權與跨河樣本，再展示通勤結果。

## v1.1.0

新北快照 5a79f0858d0a4de4 涵蓋 29 區、1,644 單車站、110 個公告捷運出口及四季住宅交易。公園 1,047 筆只有名錄，餐飲缺座標。缺漏依圖層標示，跨市可比較單車與手動價格。三半徑改變圈內統計，評分仍使用固定尺度。見[新北資料](NEW_TAIPEI.md)與[驗收](ACCEPTANCE.md)。

## v1.1.1

C15–C19、C21、C24 完成，C23 增加跨界對照，逐區人工核對仍保留。見[驗收](ACCEPTANCE.md)。

## v1.2.0

C25～C29 完成限定路網、服務日與指定站位的試辦。公車估算、地理範圍、現場驗證缺口見[通勤說明](COMMUTE.md)。

## v1.3.0

C30～C38 部分完成。補驗動態車位、逐區名錄、環境來源及現場路徑。資料稽核與外部裝置仍待完成。 [細節與驗收範圍](LIVING.md)

## v1.3.1 接續清單

真機、NVDA 與 VoiceOver、公共路段現勘與實際搭乘、其餘五組步行差異、動態車位、噪音與淹水圖資、各市逐層抽查及 GitHub 自然排程驗證。
