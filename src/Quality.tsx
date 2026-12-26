import { labels, type Data } from "./model.ts";

const reasons = {
  format: "回應空白或格式不符",
  coverage: "有效點位不足",
  quality: "日期或點位驗證失敗",
  network: "無法連線或服務異常",
  timeout: "連線逾時",
  "429": "來源限制請求頻率",
};
export function Quality({ data }: { data: Data }) {
  return (
    <section className="quality">
      <h3>來源與品質</h3>
      <p>
        住宅統計涵蓋 {Object.keys(data.housing.byArea).length}／
        {Object.keys(data.areas).length -
          Object.keys(data.extension?.areas ?? {}).length}{" "}
        區。採用率是清理後保留的列數比例，不能代表地理涵蓋率。
      </p>
      <p>
        GitHub 每日預定臺灣時間 06:17
        檢查，實際執行可能延遲。公園點位成功取得滿七天才重抓，失敗保留原日期。
      </p>
      <div className="qualityGrid">
        {(["metro", "bike", "parks", "food"] as const).map((key, i) => {
          const [rows, bad, count] = data.stats[key],
            source = data.sources?.[key];
          return (
            <article key={key}>
              <strong>{labels[i + 1]}</strong>
              <small>
                {data.retained?.includes(key)
                  ? "沿用前版，最後成功"
                  : "最後成功"}
                　{source?.fetched.slice(0, 10) ?? "未記錄"}
              </small>
              {key !== "parks" && source && (
                <small>
                  檢查於 {source.fetched.slice(0, 16).replace("T", " ")} ·
                  下次於每日更新
                </small>
              )}
              {key === "parks" && (
                <small>
                  {data.parkCheck ? (
                    <>
                      {data.parkCheck.source} ·{" "}
                      {
                        {
                          reuse: "沿用有效快照",
                          fallback: "更新失敗，保留快照",
                          loaded: "已載入",
                        }[data.parkCheck.state]
                      }
                      <br />
                      檢查於{" "}
                      {data.parkCheck.checked.slice(0, 16).replace("T", " ")}
                    </>
                  ) : (
                    "既有快照"
                  )}
                  {source &&
                    Date.now() - Date.parse(source.fetched) >= 604800000 &&
                    " · 已達七天，待更新"}
                  <br />
                  {data.parkCheck?.state === "fallback" && (
                    <>
                      {reasons[data.parkCheck.reason!] || "來源或驗證異常"} ·
                      下次執行重試
                      <br />
                    </>
                  )}
                  {source &&
                    Date.now() - Date.parse(source.fetched) < 604800000 && (
                      <>
                        下次抓取不早於{" "}
                        {new Date(
                          Date.parse(source.fetched) + 604800000,
                        ).toLocaleString("zh-TW", { timeZone: "Asia/Taipei" })}
                        <br />
                      </>
                    )}
                  僅指公園點位，面積另計。
                </small>
              )}
              <p>
                採用 {count.toLocaleString("zh-TW")}／
                {rows.toLocaleString("zh-TW")} 筆
              </p>
              <meter
                min={0}
                max={rows}
                value={count}
                aria-label={labels[i + 1] + "採用率"}
              />
              <small>
                採用 {((100 * count) / rows).toFixed(1)}% · 無效 {bad} 筆（
                {((100 * bad) / rows).toFixed(2)}%）
              </small>
            </article>
          );
        })}
      </div>
      <small>
        未採用資料也包含市界篩選或去重排除的紀錄。餐飲以去重後的地點數計算。
      </small>
    </section>
  );
}
