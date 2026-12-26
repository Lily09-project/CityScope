# GitHub Pages 維運

## 1.0.2 更新方式

GitHub Actions 每日臺北時間 06:17 觸發，可能因佇列延遲。本機不設排程。需要手動更新時可依下列步驟操作。

1. 在能連線至市府的環境執行 `python -X utf8 sync_parks.py --publish`。省略 --publish 可只驗證。工具在暫存目錄建立獨立 Git 索引，只推送 park-data 分支的 parks.json，不會觸發 Pages。
2. 在 Actions 選取 Test and publish → Run workflow。工作流程會讀取 park-data 分支、正式站及 main 快照，用較新的合格圖層，並更新其他來源。每日工作亦執行相同步驟。
3. 核對工作紀錄的 Park layer、Snapshot 與正式站資料頁。七天內的合格公園圖層可重用，超過七天或勾選 force_parks 才直接連線。GitHub 的 Ubuntu 與 macOS 曾連線逾時。公園連線逾時 4 秒、讀取逾時 20 秒，暫時錯誤一秒後再試一次。失敗時保留原始日期與警示，下次更新再檢查。

2026-12-26 GitHub 主機仍無法連線公園 API（[ConnectTimeout](https://github.com/Lily09-project/CityScope/actions/runs/51901580240)），同日本機取得 812 筆。公園資料要維持在七天內，須每週執行一次步驟 1。逾期時工作紀錄會列出資料天數與這個指令，正式站繼續使用上一份公園資料。其他來源短暫失敗的處理見[沿用圖層](DATA_CONTRACT.md#沿用圖層)。

[網站](https://lily09-project.github.io/CityScope/) · [工作流程](../.github/workflows/pages.yml) · [發布檢查](RELEASE_CHECKLIST.md)

Pages 使用 GitHub Actions。main 推送以 Node 24、鎖定依賴及相對基底建置。PR 僅驗證。建置和瀏覽器測試成功才部署 dist，工作流程比對 version.txt 與提交。手動執行會重抓原始檔。失敗批次應保留線上版本。每次發布會先取得正式快照並封存 14 天。推送 main 若任一來源早於線上版本，沿用整份線上快照。排程及手動更新若有來源倒退會失敗並留下 Actions 錯誤。通知依 GitHub 訂閱設定。

回退時從 main 建立修復分支，以 `git restore --source=<已驗證提交> -- .` 在乾淨工作樹取回版本，核對差異、建置與測試後以新提交合併。保留歷史。部署完成執行 `node scripts/smoke.mjs https://lily09-project.github.io/CityScope/` 並比對 version.txt。資料事故可從 previous-public-snapshot 下載前版做隔離重建。正式回退須另行審核，避免直接跳過時間檢查。

## 1.0.4 封存與還原演練

每次發布在更新之前上傳 previous-public-snapshot，隨後用 download-artifact 下載到隔離目錄，逐位元組比對原始快照。檢查連續四季、來源筆數、十二區、資料版本與清理後總量。任一步驟失敗都不會部署。這個流程不會直接把過期資料發布到線上。

如需人工複驗，把封存檔還原至 .local/recovery/prior.json，保留當次對應版本的 .local/prior.json，再執行下列命令。

```sh
python -c "from snapshot_guard import verify_archive, Path; verify_archive(Path('.local/prior.json'), Path('.local/recovery/prior.json'))"
```
