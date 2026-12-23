# 臺北市環境音量

在「居住」切換一般地區與道路交通。用既有投影計算候選點到同類測站的直線距離，列最近站的日、晚、夜季報值，單位 dB(A)。僅供了解測站周邊，未估算室內音量、未插值、未納入評分。新北及範圍外地點明示未涵蓋。

## 來源

- 臺北市政府環境保護局[環境音量季報](https://www.tldep.gov.taipei/Public/DownLoad/Noise_Report.aspx)，選 115 年第 2 季，依[網站開放宣告](https://www.tldep.gov.taipei/public/GovInforLink/OpenDataDeclare.aspx)標註出處。保留 ODS 兩位小數與季度，不將歷史音量稱為即時。
- 臺北市政府環境保護局[環境及交通音量監測站地點](https://data.taipei/dataset/detail?id=e2f4ebf5-bffa-40af-8056-383893721731)，政府資料開放授權條款第 1 版。使用站名、測點性質及經緯度，依唯一名稱與季報一對一對應。
- 已對應一般地區 12 站、道路交通 12 站。下一季須重新核對位置、設站數、名稱、時間與單位，更新腳本、前端及測試後再發布。

## 產製與驗證

在專案根目錄先建立 .local，安裝 requirements.txt 後執行。

```sh
python scripts/noise_download.py
python scripts/noise.py
node --test tests/noise.test.ts
node scripts/noise.mjs
```

手動產製固定季度快照，ODS 與原始 CSV 僅留本機。公開 [noise.json](../public/noise.json) 保存來源檔 SHA-256。若原站重新產生 ODS，內部時間戳可能改變，應另外核對數值。失敗時保留舊快照。載入無效 JSON 時僅停用本區，提供重試。

本機 Chrome 159 已驗兩種類型、日／晚／夜、1440／768／375／320 px 與損壞後重試。單元測試以長興點座標核對距離 0 m，日 56.32、晚 50.68、夜 48.89 dB(A)，另驗市界外、缺站、重複站、錯誤單位及缺值碼。
