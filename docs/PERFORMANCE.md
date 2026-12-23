# CityScope 效能與測試範圍

## v1.0.2

本機以正式快照比較空間索引與完整掃描，100 組固定查詢一致，單次測試 P95 約 0.244 ms。這項量測不包含地圖磚、下載、解壓與畫面更新。主程式仍超過 Vite 500 kB 警告門檻，後續需分離地圖與報告載入，再於相同網路條件重測。

執行 `node --experimental-test-coverage --test --test-coverage-include='src/*' tests/*.test.ts`，model 與 share 合計行覆蓋率 100%，分支 94.62%。Python 另以 unittest 驗證。只統計已載入的模組，介面與瀏覽器流程另見[驗收](ACCEPTANCE.md)。

後續比較須固定瀏覽器、裝置及輸入，各版本至少重跑三次，記錄中位數及尾端延遲。本輪未取得同機多次前後測。

v1.0.3 本機查詢 P95 約 0.309 ms。主程式約 545 kB，仍須拆分。

1.0.4 按需載入與測試環境見[前端驗收](FRONTEND.md)。
