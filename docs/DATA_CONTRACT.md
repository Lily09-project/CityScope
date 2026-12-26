# 公開快照契約

park-data 分支的 parks.json 僅含 schema、model、places.parks、stats.parks、sources.parks 與 sha256.parks。每筆只保留名稱與經緯度。合併時要求同版本、時間較新且不超過目前時間、官方網址相同、筆數一致、採用量介於基準的 80%～150%，並檢查座標與來源摘要格式。摘要描述原始檔，無法僅靠精簡圖層重算。

1.0.1 起，七天快取期限內使用已驗證公園資料時不標記 retained。前端以 sources.bike.fetched 判定資料批次是否超過 48 小時，另以 sources.parks.fetched 判定公園資料是否已滿七日。checked 仍表示全部來源中最早的時間。

revision 是來源摘要清單按鍵排序後序列化的 SHA-256 前 16 碼。分享與收藏依此辨識批次，舊檔以 checked 作為備援。retained 列出沿用的圖層。公園 API 連線失敗時使用儲存庫快照中的公園點位、列數、時間和摘要，不允許以新日期標記舊資料。

schema 1，model 1.0。checked 採最早擷取時間。sources 包含 URL、筆數及時戳，sha256 以相同鍵保存摘要。areas 提供 12 區的 EPSG:3826 外環，city 為合併市界。places 的 metro、bike、parks 使用名稱、經度、緯度及選填啟用狀態。food 為格心東北座標公尺與正整數筆數。housing.byArea 只含房型、樣本數與可發布的四分位數。禁止提供交易門牌與個人識別資料。

[驗證程式](../src/model.ts) 檢查版本、摘要格式、列數、座標與區級覆蓋。相容擴充可選欄位，破壞性變更須升 schema 並同步更新產生端、讀取端及測試。

## v1.1.1

[分區契約](SPATIAL.md) 增加餐飲格網 manifest、版次、SHA-256、總量與座標檢查，失敗分區退出計分。

## v1.2.0

通勤資料由 walk.json、walk.bin 和 transitSchedule.ts 組成。前兩者驗證 SHA-256，班表編入按需載入模組，分享驗證兩者版次。見[路網](WALK.md)與[交通](TRANSIT.md)。

## v1.3.0

facilities 列為分類、名稱、投影公尺 x 與 y、行政區、OSM 識別。registers 依區與類別給件數。parks-area 列區名、公園面和行政區面積平方公尺。market 含區、交易別、類別、屋齡、季別、件數及可選三個分位值。缺資料不填零。 [細節與驗收範圍](LIVING.md)

## 沿用圖層

retained 可列出 metro、bike、food、housing 與 parks。下載時若連線失敗或內容過短，管線從正式站的完整快照取回該圖層的點位、筆數、日期與摘要，日期不更新。housing 以四個季度為一組沿用。areas 用來裁切其他圖層，不能沿用。

公園以外的圖層最多沿用到擷取後七天，超過就讓工作失敗，正式站維持原狀並由 GitHub 通知。公園沒有期限，因為 GitHub 主機連不到來源，頁面會標示日期與原因。欄位改名、筆數異常等問題不沿用，直接失敗。

metro-a.json 與 metro-f.json 另有 network 欄位，標示營運者。
