# GitHub Pages 維運

[網站](https://lily09-project.github.io/CityScope/) · [工作流程](../.github/workflows/pages.yml) · [發布檢查](RELEASE_CHECKLIST.md)

Pages 使用 GitHub Actions。main 推送以 Node 24、鎖定依賴及相對基底建置。PR 僅驗證。建置和瀏覽器測試成功才部署 dist，工作流程比對 version.txt 與提交。定時或手動執行會重抓原始檔。失敗批次應保留線上版本。推送 main 會改用已提交的快照，請留意日期。

回退時從 main 建立修復分支，以 `git restore --source=<已驗證提交> -- .` 在乾淨工作樹取回版本，核對差異、建置與測試後以新提交合併。保留歷史。部署完成執行 `node scripts/smoke.mjs https://lily09-project.github.io/CityScope/` 並比對 version.txt。資料事故可單獨還原 public/taipei.json，核對資料與方法顯示的擷取時間。
