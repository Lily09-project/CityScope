# 資料流

首次載入和網址片段變更均透過 [parseShare](../src/share.ts) 解析比較連結。只接受公開清單內的 ID，以收到的順序去重後擷取前四個。收到新分享時 React 以新 key 建立比較狀態，原有私人欄位不會轉移。一般頁籤導覽保留本次編輯。[Quality](../src/Quality.tsx) 由同一份已驗證快照計算採用率與無效比例，不額外下載原始資料。

[管線](../pipeline.py) 並行取得官方檔案，清理後比對上一份快照的筆數。暫存檔寫入成功才替換公開 JSON。原始檔只留在本機。瀏覽器驗證 [契約](DATA_CONTRACT.md)，以 500 公尺分桶查詢，使用共同權重排序。價格與精確落點在 React 記憶體中，明確收藏才寫入公開 ID、權重及版本。私人位置暫停街道圖層，公開點的可視區域仍會向 OSM 請求圖磚。

### 地圖換頁與繪製

正式站在快速重選地標並換頁時，偶爾遇到 clearRect 讀取已釋放的畫布。先移除路徑仍可重現。每次掛載分配獨立的 Leaflet Canvas，卸載前標記已釋放，讓先前排入的重繪回呼直接返回。該處使用 Leaflet 1.9.4 的內部 _redraw 方法，升級時須重新確認。測試時連續操作搜尋、比較、分享與返回地圖，檢查瀏覽器錯誤和地標顯示。

## v1.1.1

建置時 partition.mjs 產生分區。tiles.ts 集中處理下載與驗證，ScoreLab 顯示試算，ScoreReport 輸出公開表格。

## v1.2.0

Commute.tsx 按路由載入，walk.ts 驗證本機路網，transit.ts 依班表搜尋，commuting.ts 處理轉乘與多來源可達格。JourneyMap.tsx 使用離線路網繪圖。詳見[架構與回退](COMMUTE.md)。

## v1.3.0

新增獨立的 Living 路由，分別載入設施、名錄、公園面與行情，與 Commute 共用 Costs 元件及 budget 純函式。costCompare.ts 由同一個 cost 函式試算各地並排、通勤次數與時間價值，sensitivity.ts 由同一個 rank 函式試算選址上限，MiniChart 供兩者繪圖。 [細節與驗收範圍](LIVING.md)
