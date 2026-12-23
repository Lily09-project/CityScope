import { labels, type Data } from "./model.ts";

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
      <div className="qualityGrid">
        {(["metro", "bike", "parks", "food"] as const).map((key, i) => {
          const [rows, bad, count] = data.stats[key],
            source = data.sources?.[key];
          return (
            <article key={key}>
              <strong>{labels[i + 1]}</strong>
              <small>
                {data.retained?.includes(key) ? "沿用前版" : "擷取日期"}　
                {source?.fetched.slice(0, 10) ?? "未記錄"}
              </small>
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
