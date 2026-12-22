# GitHub Pages 維運

## 1.0.1 更新方式

臺北時間每週三 05:30，由維護者的本機排程執行 `python -X utf8 sync_parks.py --publish`，需本機可執行排程、已安裝 Python 依賴且有 Git 推送權限。不加 --publish 可只下載及驗證。工具在暫存目錄建立獨立 Git 索引，只推送 park-data 分支的 parks.json，禁止強制覆寫。該分支不觸發 Pages。資料會在 06:17 的每日工作中整合。裝置離線或執行延遲時，下一次每日工作可取得已完成同步的資料。

官方端點在 GitHub 的 Ubuntu 和 macOS 測試環境曾發生連線逾時。每日工作先比較 main、正式站、park-data 的擷取時間、格式、來源、座標和筆數，選取更新的合格圖層。看到 Newer verified park layer from park-data 表示已採用獨立同步。若每週排程漏跑，先核對分支時間和本機執行紀錄。

每日與一般手動執行使用 `python pipeline.py --published --scheduled`。公園最近成功擷取未滿七天時直接採用，滿七天才向官方要求下載。正式站無法連線時以儲存庫為基準。工作紀錄的 Park layer 會列出 official API、weekly cache 或 fallback 和原始時間。

要提前重抓可在 Actions 的 Run workflow 勾選 force_parks，執行 `python pipeline.py --published`。公園每次連線等待 4 秒、讀取逾時 20 秒。暫時錯誤等待一秒再試一次，過期時每日重試。若雲端持續連不上，可在能連線的環境執行 `python pipeline.py`、核對摘要及筆數後提交 public/taipei.json。不要改寫日期。

[網站](https://lily09-project.github.io/CityScope/) · [工作流程](../.github/workflows/pages.yml) · [發布檢查](RELEASE_CHECKLIST.md)

Pages 使用 GitHub Actions。main 推送以 Node 24、鎖定依賴及相對基底建置。PR 僅驗證。建置和瀏覽器測試成功才部署 dist，工作流程比對 version.txt 與提交。定時或手動執行會重抓原始檔。失敗批次應保留線上版本。推送 main 會改用已提交的快照，請留意日期。

回退時從 main 建立修復分支，以 `git restore --source=<已驗證提交> -- .` 在乾淨工作樹取回版本，核對差異、建置與測試後以新提交合併。保留歷史。部署完成執行 `node scripts/smoke.mjs https://lily09-project.github.io/CityScope/` 並比對 version.txt。資料事故可單獨還原 public/taipei.json，核對資料與方法顯示的擷取時間。
