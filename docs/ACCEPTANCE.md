# CityScope｜測試與發布

[企劃驗收表](../PLAN.md#9-驗收與測試) · [工作流程](../.github/workflows/pages.yml)

| 位置 | 覆蓋項目 |
| --- | --- |
| tests/scoring.test.ts | S01、S02、G01～G03 的核心案例。手算、權重、100 點全掃描對照、500 公尺邊界 |
| scripts/smoke.mjs | 桌機 1440 × 900、觸控模擬 390 × 844。載入、搜尋、三地比較、綠地偏好、租金、行政區及重整 |
| pipeline.py | 12 區、來源列數及異常比例，公開快照以暫存檔完整寫入後替換 |
| Pages | 部署後檢查 version.txt 與提交一致。可用 node scripts/smoke.mjs https://lily09-project.github.io/CityScope/ 複驗 |

v0.1.0 的四項核心測試通過。[首次部署紀錄](https://github.com/Lily09-project/CityScope/actions/runs/51017567873)使用儲存庫快照。正式站已通過桌機與手機尺寸的 Chrome 操作測試。每日排程更新另依各次工作紀錄判定。

主分支推送使用已提交的快照。手動與排程執行會抓取新資料，僅更新部署產物。更新後若需要保留特定日期的快照，請另存公開 JSON 和雜湊。回退時以已驗證的程式與快照建立還原提交，通過測試再部署。

發行前另需驗證實機效能、跨期交易修正、手動回退與資料覆蓋。每次修改應同步 README、方法、測試與截圖，詳細規則見企劃第 11 章。
