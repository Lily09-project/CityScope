import { useState, useEffect } from "react";
import type { Details } from "./model.ts";
import { project, distance } from "./model.ts";
import Noise from "./Noise.tsx";
import Parking from "./Parking.tsx";
import { Costs } from "./Costs.tsx";
import { SideBySide, letter } from "./SideBySide.tsx";
type Facility = [string, string, number, number, string, string];
type Market = [
  string,
  string,
  string,
  string,
  string,
  number,
  number?,
  number?,
  number?,
];
function useFile<T>(name: string, valid: (v: any) => boolean) {
  const [data, set] = useState<T[]>(),
    [version, setVersion] = useState<string>(),
    [failed, fail] = useState(false),
    [retry, again] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 15000);
    let active = true;
    fail(false);
    fetch("./" + name + ".json", { signal: abort.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((v) => {
        if (!Array.isArray(v.rows) || !v.rows.length || !v.rows.every(valid))
          throw Error();
        if (active) {
          set(v.rows);
          setVersion(
            typeof v.version === "string" &&
              Number.isFinite(Date.parse(v.version))
              ? v.version
              : undefined,
          );
        }
      })
      .catch(() => {
        if (active) fail(true);
      })
      .finally(() => clearTimeout(timer));
    return () => {
      active = false;
      abort.abort();
      clearTimeout(timer);
    };
  }, [retry, name]);
  return {
    data,
    version,
    failed,
    notice: failed ? (
      <button onClick={() => again(retry + 1)}>資料無法載入，重試</button>
    ) : !data ? (
      // The rows below already hold the space, so this is only announced.
      <p role="status" className="unseen">
        正在讀取…
      </p>
    ) : null,
  };
}
const sections = [
  "附近設施",
  "行政區名錄",
  "區域行情",
  "每月居住成本",
  "臺北市路外停車",
  "環境音量",
  "公園面積與空品",
];
// The address after # names a page, so these cannot be ordinary links.
function jump(title: string) {
  const heading = [
    ...document.querySelectorAll<HTMLElement>(".living h2, .living h3"),
  ].find((h) => h.textContent === title);
  if (!heading) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
  heading.scrollIntoView({ block: "start" });
}
export default function Living({ list }: { list: Details[] }) {
  const registers = useFile<[string, string, number]>(
    "registers",
    (r) =>
      Array.isArray(r) &&
      r.length === 3 &&
      typeof r[0] === "string" &&
      typeof r[1] === "string" &&
      Number.isInteger(r[2]) &&
      r[2] > 0,
  );
  const parks = useFile<[string, number, number]>(
    "parks-area",
    (r) =>
      Array.isArray(r) &&
      typeof r[0] === "string" &&
      Number.isFinite(r[1]) &&
      Number.isFinite(r[2]) &&
      r[1] >= 0 &&
      r[1] <= r[2] &&
      r[2] > 0,
  );
  const [air, setAir] = useState<{
    start: string;
    end: string;
    rows: [
      string,
      number,
      number,
      [number, number | null],
      [number, number | null],
    ][];
  }>();
  useEffect(() => {
    const controller = new AbortController();
    fetch("./air.json", { signal: controller.signal })
      .then((r) => r.json())
      .then((v) => {
        if (
          typeof v.start === "string" &&
          typeof v.end === "string" &&
          Date.parse(v.end) - Date.parse(v.start) === 30 * 86400000 &&
          Array.isArray(v.rows) &&
          v.rows.length &&
          v.rows.every(
            (row: any) =>
              typeof row[0] === "string" &&
              Number.isFinite(row[1]) &&
              row[1] > 24.5 &&
              row[1] < 25.5 &&
              row[2] > 121 &&
              row[2] < 122.2 &&
              Number.isFinite(row[2]) &&
              [row[3], row[4]].every(
                (s) =>
                  Array.isArray(s) &&
                  Number.isInteger(s[0]) &&
                  s[0] <= 720 &&
                  s[0] >= 0 &&
                  (s[0] < 540
                    ? s[1] === null
                    : Number.isFinite(s[1]) && s[1] >= 0),
              ),
          )
        )
          setAir(v);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  const f = useFile<Facility>(
    "facilities",
    (r) =>
      Array.isArray(r) &&
      r.length === 6 &&
      typeof r[0] === "string" &&
      typeof r[1] === "string" &&
      Number.isFinite(r[2]) &&
      Number.isFinite(r[3]) &&
      /^[nw]\d+$/.test(r[5]),
  );
  const m = useFile<Market>(
    "market",
    (r) =>
      Array.isArray(r) &&
      r.slice(0, 5).every((v) => typeof v === "string") &&
      Number.isInteger(r[5]) &&
      r[5] >= 10 &&
      (r[5] < 30
        ? r.length === 6
        : r.length === 9 && r.slice(6).every(Number.isFinite)),
  );
  const [kind, pick] = useState("藥局"),
    [radius, setRadius] = useState(500),
    [sale, change] = useState(false),
    [type, select] = useState("整棟(戶)出租"),
    [age, choose] = useState("全屋齡");
  const places = list.map(({ p, area }) => {
    const row = parks.data?.find((r) => r[0] === area);
    return {
      row: row && row[1] > 0 ? row : undefined,
      station: area
        ? air?.rows
            .map(([name, lat, lon, aq, pm]) => ({
              name,
              aq,
              pm,
              d: distance(p.xy, project([lon, lat])),
            }))
            .sort((a, b) => a.d - b.d)[0]
        : undefined,
    };
  });
  const reading = (value?: [number, number | null], unit = "") =>
    value ? (
      <>
        {value[1] === null ? "不足" : value[1] + unit}
        <small>（{value[0]}/720）</small>
      </>
    ) : (
      "—"
    );
  const rows = m.data?.filter((x) => x[1] === (sale ? "買賣" : "租賃")) ?? [];
  return (
    <div className="living">
      <p>
        比較地圖上的候選地點 · <a href="#/">變更選點</a> ·{" "}
        <a href="#/commute">帶入通勤路線試算</a>
      </p>
      <div className="jumps" role="group" aria-label="跳到本頁段落">
        {sections.map((title) => (
          <button type="button" key={title} onClick={() => jump(title)}>
            {title}
          </button>
        ))}
      </div>
      <section>
        <div className="costHead">
          <h2>附近設施</h2>
          <select
            aria-label="設施類別"
            value={kind}
            onChange={(e) => pick(e.target.value)}
          >
            {[...new Set(f.data?.map((x) => x[0]) ?? [kind])].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <select
            aria-label="直線半徑"
            value={radius}
            onChange={(e) => setRadius(+e.target.value)}
          >
            {[300, 500, 1000].map((n) => (
              <option key={n} value={n}>
                {n} 公尺
              </option>
            ))}
          </select>
        </div>
        {f.notice}
        {!f.failed && (
          <div className={"costGrid nearby" + (f.data ? "" : " waiting")}>
            {list.map(({ p, area, regionalEdge }, i) => {
              const near = (f.data ?? [])
                .filter((r) => r[0] === kind)
                .map((r) => ({
                  r,
                  d: Math.hypot(r[2] - p.xy[0], r[3] - p.xy[1]),
                }))
                .filter((x) => x.d <= radius)
                .sort((a, b) => a.d - b.d);
              return (
                <article key={p.id}>
                  <h3>
                    {letter(i)}　{p.name}
                  </h3>
                  <b className="metric">
                    {!f.data
                      ? "讀取中"
                      : area
                        ? near.length + " 處標記"
                        : "範圍外"}
                  </b>
                  {area && regionalEdge < radius + 4 && (
                    <p>部分範圍超出資料邊界</p>
                  )}
                  {area &&
                    near.slice(0, 5).map(({ r, d }) => (
                      <div className="nearRow" key={r[5]}>
                        <a
                          href={
                            "https://www.openstreetmap.org/" +
                            (r[5][0] === "n" ? "node/" : "way/") +
                            r[5].slice(1)
                          }
                          target="_blank"
                          rel="noreferrer"
                        >
                          {r[1]}
                        </a>
                        <span>{Math.round(d)} m</span>
                      </div>
                    ))}
                  {f.data && area && !near.length && (
                    <small>未找到標記，實際供給待查。</small>
                  )}
                </article>
              );
            })}
          </div>
        )}
        <p>
          顯示最近五處，採直線距離，包含建物代表點。僅供探索，未核實營業、學區、名額或即時車位。
          <a href="https://www.openstreetmap.org/copyright">
            © OpenStreetMap contributors · ODbL
          </a>{" "}
          {f.version && (
            <>
              {" "}
              · <time dateTime={f.version}>{f.version.slice(0, 10)}</time>
            </>
          )}
        </p>
      </section>
      <section>
        <h2>行政區名錄</h2>
        <p>
          全區登錄筆數與上方半徑內標記分開計算。名錄可能有延遲，醫療類別按機構名稱辨識。
        </p>
        {registers.notice}
        {!registers.failed && (
          <SideBySide
            label="行政區名錄"
            corner="登錄筆數"
            heads={list.map(({ area }) => area ?? "範圍外")}
            rows={[
              "醫院",
              "診所",
              "藥局",
              "幼兒園",
              "國小",
              "國中",
              "一般高中",
              "圖書館",
            ].map((k) => [
              k,
              list.map(({ area }) =>
                registers.data
                  ? (registers.data.find(
                      (r) => r[0] === area && r[1] === k,
                    )?.[2] ?? "無可核對資料")
                  : "…",
              ),
            ])}
          />
        )}
        <small>
          2026-12-23 整理 · 政府資料開放授權條款第 1 版 ·{" "}
          <a href="https://data.gov.tw/dataset/15393">衛福部醫療機構</a>、
          <a href="https://data.gov.tw/dataset/39284">健保特約藥局</a>、
          <a href="https://data.gov.tw/dataset/6086">115 學年幼兒園</a>、
          <a href="https://data.gov.tw/dataset/6087">國小</a>、
          <a href="https://data.gov.tw/dataset/6088">國中</a>、
          <a href="https://data.gov.tw/dataset/6089">一般高中</a>、
          <a href="https://data.gov.tw/dataset/99567">公共圖書館</a>
        </small>
      </section>
      <section>
        <div className="costHead">
          <h2>區域行情</h2>

          <select
            aria-label="交易類型"
            value={sale ? "買賣" : "租賃"}
            onChange={() => {
              change(!sale);
              select(sale ? "整棟(戶)出租" : "住宅大樓");
              choose(sale ? "全屋齡" : "10至29年");
            }}
          >
            <option>租賃</option>
            <option>買賣</option>
          </select>
          <select
            aria-label="住宅類型"
            value={type}
            onChange={(e) => select(e.target.value)}
          >
            {[...new Set(rows.map((r) => r[2]))].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          {sale && (
            <select
              aria-label="屋齡"
              value={age}
              onChange={(e) => choose(e.target.value)}
            >
              {["未滿10年", "10至29年", "30年以上", "未知"].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          )}
        </div>
        {m.notice}
        {!m.failed && (
          <SideBySide
            label="區域行情"
            corner={sale ? "萬元／坪" : "元／月"}
            heads={list.map(({ area }) => area ?? "範圍外")}
            rows={["114S4", "115S1", "115S2", "115S3"].map((q) => [
              q.replace("S", " Q"),
              list.map(({ area }) => {
                const r = rows.find(
                  (v) =>
                    v[0] === area &&
                    v[2] === type &&
                    v[3] === age &&
                    v[4] === q,
                );
                if (!r) return m.data ? "資料不足" : "…";
                return (
                  <>
                    {r[7] !== undefined && <b>{r[7].toLocaleString()}</b>}
                    <small>
                      {r[7] !== undefined && (
                        <>
                          {r[6]!.toLocaleString()}～{r[8]!.toLocaleString()}
                          <br />
                        </>
                      )}
                      {r[5]} 筆
                    </small>
                  </>
                );
              }),
            ])}
          />
        )}
        <p>
          <a href="https://plvr.land.moi.gov.tw/DownloadOpenData">
            內政部實價登錄
          </a>{" "}
          · 民國年季別。30 筆以上顯示中位數與中間 50% 範圍，10～29
          筆只報件數。登錄有時間差，租金為申報總額，管理費等內含項目可能不同。
        </p>
      </section>
      <Costs
        key={JSON.stringify(list.map((x) => x.p.id))}
        names={list.map((x) => x.p.name)}
        targets={["日常通勤"]}
        initial={list.map(() => ({
          housing: "",
          fixed: "0",
          ticket: "0",
          rides: [
            {
              frequency: "20",
              unit: "monthly",
              out: "",
              back: "",
              seconds: "",
              returnSeconds: "",
              pass: false,
            },
          ],
        }))}
      />
      <Parking list={list} />
      <Noise list={list} />
      <section>
        <h2>公園面積與空品</h2>
        {parks.notice}
        <SideBySide
          label="公園面積與空品"
          corner="項目"
          heads={list.map(({ area }) => area ?? "邊界外")}
          rows={[
            [
              "公園面積",
              places.map(({ row }) =>
                row
                  ? (row[1] / 10000).toFixed(1) + " 公頃"
                  : parks.data || parks.failed
                    ? "資料不足"
                    : "…",
              ),
            ],
            [
              "占行政區",
              places.map(({ row }) =>
                row ? ((100 * row[1]) / row[2]).toFixed(2) + "%" : "—",
              ),
            ],
            [
              "最近測站",
              places.map(({ station }) =>
                station ? (
                  <>
                    {station.name}
                    <small>約 {Math.round(station.d).toLocaleString()} m</small>
                  </>
                ) : (
                  "缺完整快照"
                ),
              ),
            ],
            ["AQI", places.map(({ station }) => reading(station?.aq))],
            [
              "PM2.5",
              places.map(({ station }) => reading(station?.pm, " μg/m³")),
            ],
          ]}
        />
        {air && <p>空品為 {air.start} 起 30 日均值，括號為有效時數。</p>}
        <small>
          2026-12-22 · OSM
          封閉公園面依行政區裁切合併，可能遺漏複合圖形。空品採最近可用測站，滿
          540 小時才報值。
        </small>
        <p>公園點位無法代表綠覆率。噪音、淹水及空品資料尚未納入生活圈評分。</p>
        <a href="https://data.moenv.gov.tw/dataset/detail/AQX_P_488">
          環境部歷史空氣品質
        </a>
        　<a href="https://data.gov.tw/dataset/25766">淹水潛勢圖與使用限制</a>
      </section>
    </div>
  );
}
