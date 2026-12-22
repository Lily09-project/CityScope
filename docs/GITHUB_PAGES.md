# GitHub Pages 維運

## 1.0.1 更新方式

不設本機或雲端定時排程。需要更新時依序執行以下步驟。

1. 在能連線至市府的環境執行 `python -X utf8 sync_parks.py --publish`。省略 --publish 可只驗證。工具在暫存目錄建立獨立 Git 索引，只推送 park-data 分支的 parks.json，不會觸發 Pages。
2. 在 Actions 選取 Test and publish → Run workflow。工作流程會讀取 park-data 分支、正式站及 main 快照，用較新的合格圖層，並更新其他來源。手動觸發才會連線更新資料。
3. 核對工作紀錄的 Park layer、Snapshot 與正式站資料頁。七天內的合格公園圖層可重用，超過七天或勾選 force_parks 才直接連線。GitHub 的 Ubuntu 與 macOS 曾連線逾時。公園連線逾時 4 秒、讀取逾時 20 秒，暫時錯誤一秒後再試一次。失敗時保留原始日期與警示，沒有背景重試。

[網站](https://lily09-project.github.io/CityScope/) · [工作流程](../.github/workflows/pages.yml) · [發布檢查](RELEASE_CHECKLIST.md)

Pages 使用 GitHub Actions。main 推送以 Node 24、鎖定依賴及相對基底建置。PR 僅驗證。建置和瀏覽器測試成功才部署 dist，工作流程比對 version.txt 與提交。手動執行會重抓原始檔。失敗批次應保留線上版本。推送 main 會改用已提交的快照，請留意日期。

回退時從 main 建立修復分支，以 `git restore --source=<已驗證提交> -- .` 在乾淨工作樹取回版本，核對差異、建置與測試後以新提交合併。保留歷史。部署完成執行 `node scripts/smoke.mjs https://lily09-project.github.io/CityScope/` 並比對 version.txt。資料事故可單獨還原 public/taipei.json，核對資料與方法顯示的擷取時間。
