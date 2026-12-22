# 公開快照契約

schema 1，model 1.0。checked 採最早擷取時間。sources 包含 URL、筆數及時戳，sha256 以相同鍵保存摘要。areas 提供 12 區的 EPSG:3826 外環，city 為合併市界。places 的 metro、bike、parks 使用名稱、經度、緯度及選填啟用狀態。food 為格心東北座標公尺與正整數筆數。housing.byArea 只含房型、樣本數與可發布的四分位數。禁止提供交易門牌與個人識別資料。

[驗證程式](../src/model.ts) 檢查版本、摘要格式、列數、座標與區級覆蓋。相容擴充可選欄位，破壞性變更須升 schema 並同步更新產生端、讀取端及測試。
