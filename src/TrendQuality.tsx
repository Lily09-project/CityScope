import type { CSSProperties } from "react";
import { best, type City, type Manifest, type Quality } from "./trendModel.ts";

const share = (n: number | null) =>
  n === null ? "—" : Math.round(n * 100) + "%";
const count = (n: number) => n.toLocaleString("zh-TW");
const paint = (n: number) => ({ "--fill": n }) as CSSProperties;

/** How complete, how stable and how widespread the published figures are. */
export default function TrendQuality({
  manifest,
  quality,
  id,
  region,
  rent,
  periods,
}: {
  manifest: Manifest;
  quality: Quality;
  id: string;
  region: City;
  rent: boolean;
  periods: string[];
}) {
  const kind = rent ? "c" : "a",
    kindName = rent ? "租賃" : "買賣";
  const from = rent ? manifest.rentFrom : 0,
    last = periods.length - 1;
  // Newest first, so that the recent quarters need no scrolling.
  const quarters = periods.slice(from).toReversed();
  const { groups, ready, moves } = quality.drift[kind];
  const checks = quality.revisions.toReversed();
  const zones = region.zones.map((z) => {
    const cells = quarters.map((_, i) => best(z, rent, last - i));
    return { name: z.name, cells, recent: Math.max(...cells.slice(0, 4)) };
  });
  const recent = (n: number) =>
    n >= 30
      ? "已有價格"
      : n
        ? "最多 " + n + " 件，還差 " + (30 - n) + " 件"
        : "不到 10 件";
  return (
    <section className="tr-panel tr-quality">
      <h2>這些數字有多可靠</h2>
      <h3>最新幾季還會補登</h3>
      <p>
        一季的檔案公布時，很多交易還沒登錄，後面幾季的檔案才會補上。以下是
        {region.city}過去各季在當時已登錄的比例（以四季後的件數為 100%）。
      </p>
      <div className="tr-late">
        {[0, 1, 2, 3].map((lag) => (
          <dl key={lag}>
            <dt>
              {periods[last - lag]}
              <small>
                {lag ? "公布後又過 " + lag + " 季" : "剛公布的一季"}
              </small>
            </dt>
            {(["a", "c"] as const).map((k) => {
              const n = quality.late[k][id][lag];
              return (
                <dd key={k}>
                  {k === "a" ? "買賣" : "租賃"} <b>{share(n)}</b>
                  <i style={paint(n ?? 0)} />
                </dd>
              );
            })}
          </dl>
        ))}
      </div>
      <p>
        全臺{kindName}的 {count(groups)} 組價格中，剛公布時只有{" "}
        {count(ready[0])} 組件數足夠，中位數和四季後通常相差{" "}
        {moves[0][0].toFixed(1)}
        %，十組約有一組超過 {moves[0][1].toFixed(1)}%。再過一季有{" "}
        {count(ready[1])} 組，通常相差 {moves[1][0].toFixed(1)}%。
      </p>
      <h3>官方檔案有沒有改過</h3>
      {checks.length ? (
        <ul>
          {checks.map((c) => {
            const total = c.groups.reduce((n, g) => n + g[1], 0),
              moved = c.groups.filter((g) => g[2]);
            return (
              <li key={c.date}>
                <b>{c.date}</b>　重新下載 {c.files} 季原始檔比對，
                {c.changed.length
                  ? c.changed.map((q) => q.replace("S", " Q")).join("、") +
                    " 的檔案已更新"
                  : "沒有檔案改過"}
                。
                {moved.length
                  ? moved
                      .map(
                        ([q, n, d]) =>
                          q.replace("S", " Q") + " 有 " + d + "／" + n + " 組",
                      )
                      .join("、") + "統計因此更動。"
                  : count(total) + " 組統計與先前相同。"}
              </li>
            );
          })}
        </ul>
      ) : (
        <p>尚未比對過。</p>
      )}
      <h3>哪些地區有足夠的{kindName}件數</h3>
      <p>
        數字是該季至少有一組滿 30
        件、可列出價格的區數，底色越深代表佔該縣市越多區。
        {rent &&
          "官方租賃檔從 " +
            quarters.at(-1) +
            " 起才註明出租型態，之前無法比較。"}
      </p>
      <div
        className="tr-scroll tr-cover"
        tabIndex={0}
        role="region"
        aria-label="各縣市每季有價格的區數"
      >
        <table aria-label="各縣市每季有價格的區數">
          <thead>
            <tr>
              <th scope="col">縣市</th>
              {quarters.map((q) => (
                <th scope="col" key={q}>
                  {q}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Object.entries(manifest.cities).map(([k, c]) => (
              <tr key={k} aria-current={k === id || undefined}>
                <th scope="row">
                  {c.city}
                  <small> {c.zones} 區</small>
                </th>
                {quality.coverage[kind][k]
                  .slice(from)
                  .toReversed()
                  .map(([, priced], i) => (
                    <td key={i} style={paint(priced / c.zones)}>
                      {priced || "·"}
                    </td>
                  ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        {region.city}各區每季件數最多的一組。滿 30 件（深底）才列價格，10～29
        件只列件數，「·」代表不到 10 件。
      </p>
      <div
        className="tr-scroll tr-cover"
        tabIndex={0}
        role="region"
        aria-label={region.city + "各區每季最多的一組件數"}
      >
        <table aria-label={region.city + "各區每季最多的一組件數"}>
          <thead>
            <tr>
              <th scope="col">行政區</th>
              <th scope="col">最近四季</th>
              {quarters.map((q) => (
                <th scope="col" key={q}>
                  {q}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {zones.map((z) => (
              <tr key={z.name}>
                <th scope="row">{z.name}</th>
                <td>{recent(z.recent)}</td>
                {z.cells.map((n, i) => (
                  <td key={i} style={paint(n >= 30 ? 1 : n ? 0.3 : 0)}>
                    {n || "·"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
