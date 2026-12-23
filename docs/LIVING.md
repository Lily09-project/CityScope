# CityScope v1.3.0｜居住比較

從地圖選兩個地點，切到「居住」。先選藥局及 500 公尺，再切換到圖書館。對照區級名錄和季度行情，最後點「載入雙地範例」。返回已選地點會恢復剛才試算。若要套入時刻，在「通勤」設定目的地，展開「試算住房與通勤月支出」。

[桌機](screenshots/living-1440.png) · [平板](screenshots/living-768.png) · [手機寬度](screenshots/living-375.png) · [路線比較與現勘表](ROUTE_CHECK.md)

## 怎麼看數字

- 直線距離取 TWD97 TM2 分帶 121 公尺座標，按選定半徑計數並列最近五筆。未涵蓋地區、缺資料與零筆標記分開。學校距離無法判定入學資格，機構清單無法保證即時服務。
- 行政區名錄只列能識別到區的機構。OSM 點位和區級名錄有不同分母，不合併計數，不調整既有生活圈分數。
- 買賣與租賃採民國 114 Q4 至 115 Q3 的四批[內政部實價登錄](https://plvr.land.moi.gov.tw/DownloadOpenData)。按縣市、交易別及編號保留後批更正，按交易日期分季。限住家用、備註空白。買賣有車位須能扣除價格及面積，淨價除以淨平方公尺後乘 3.305785 再除以一萬。屋齡採交易年減完工年。租賃限期間有效的房屋，不含獨立車位或房屋加車位，按出租型態列申報額。登錄範圍、內含費用和延遲會影響解讀。
- 445 個分組涵蓋 32 區。各季各類至少 30 筆才顯示中間 50% 與中位數，10～29 筆只列件數。其他情況顯示資料不足。原始門牌、機構聯絡方式、個別交易均不隨站發布。
- A 月租 22,000 元、固定費 1,000 元，20 天各 35＋30 元，合計 24,300 元、25 小時。B 月租 23,000 元、固定費 500 元，20 天各 15＋15 元，合計 24,100 元、16 小時 40 分。預算 24,200 元時只有 B 符合。週單程按 52 ÷ 12 月化，回程請另填。月票只抵勾選項目。未填與零元分開，缺值只列小計。手填住房與地區行情分開，預算、費用、回程與差額不進分享或列印。

## 資料清冊與重建

2026-12-23 整理。政府來源依[政府資料開放授權條款第 1 版](https://data.gov.tw/license)標示。原檔置於 .local，UTF-8 公開資料不含 API 金鑰。來源檔可能更新，請比對 [registers.json](../public/registers.json) 中的原檔 SHA-256。變更快照前須重做日期、分類、行政區抽查與授權確認。

| 圖層 | 來源與限制 | 生成方式 |
| --- | --- | --- |
| 行政區醫療 | [衛福部機構名錄](https://data.gov.tw/dataset/15393)依名稱含診所或醫院篩選，不能推定完整法定分類。[健保特約藥局](https://data.gov.tw/dataset/39284)核對合約起訖 | 機構碼去重。ODS 放 .local/current-15393，藥局 CSV 放 .local/source-39284 |
| 教育、公共服務 | 教育部 115 學年[幼兒園](https://data.gov.tw/dataset/6086)、[國小](https://data.gov.tw/dataset/6087)、[國中](https://data.gov.tw/dataset/6088)、[一般高中](https://data.gov.tw/dataset/6089)與[公共圖書館](https://data.gov.tw/dataset/99567) | CSV 與圖書館 JSON 依資料集 ID 放 .local/current-ID。校碼或同區館名去重。執行 python scripts/registers.py |
| 半徑設施、公園面 | [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，同[步行圖原檔](WALK.md)。[設施](../public/facilities.json)及[公園面彙總](../public/parks-area.json)中的 OSM 衍生資料依 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供 | osmium 4.4.0、pyproj、shapely。放 .local/tw.pbf，執行 python scripts/facilities.py 和 python scripts/parks_area.py。取具名點及封閉面代表點，排除明示私人或禁止使用者，同區同類同名可能合併分支。公園封閉面裁切聯集後除以行政區面積，未含複合關係，不能推定綠覆率 |
| 行情 | 內政部原始批次 .local/raw/114S4 至 115S3 | python scripts/market.py 生成 [market.json](../public/market.json) |
| 空品 | [環境部 AQX_P_488](https://data.gov.tw/dataset/151824) 於 2026-12-24 取得 19 站資料。11 月 24 日至 12 月 23 日，AQI 每站 711～716 小時，PM2.5 為 697～714 小時。採 [30 日快照](../public/air.json) | python scripts/air_download.py 2026-12-24 或 python scripts/air.py 本機CSV 截止日，日期格式 YYYY-MM-DD，不含截止日。臺灣時間 30 個完整日，AQI、PM2.5 各自至少 540 個有效小時，重複矛盾值拒收。重建前核對單位與合法來源 |

## 待驗收

- 大專、運動中心、停車目前只有 OSM 靜態候選點，名錄交叉驗證、動態車位、現況及逐類逐區抽查仍待完成。現有單車資料沿用原圖層。
- 噪音、可合法轉製的淹水圖尚未通過來源及品質驗收。頁面提供來源指引。空品採最近測站，歷史均值無法代表當前或室內狀況。
- 保留雙北試辦範圍。未現勘或實搭，GitHub 自然排程待驗。本次 GitHub 執行環境直連發生 ConnectTimeout。原站本機公園端點回應 812 筆，未據此換版。
- 讀屏與實體裝置待驗。Safari 結果另見 [驗收紀錄](ACCEPTANCE.md)。
