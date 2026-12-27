import { useState, useEffect, type CSSProperties, type ReactNode } from "react";
import { Download, Plus, TrendingUp, X } from "lucide-react";
import {
  amount,
  lease,
  purchase,
  ages,
  series,
  change,
  checkCity,
  checkManifest,
  checkQuality,
  choose,
  groups,
  registered,
  type Group,
  type Quality,
  type Manifest,
  type Zone,
  type City,
  type TrendRow,
} from "./trendModel.ts";
import TrendQuality from "./TrendQuality.tsx";
import "./trends.css";

type Picked = { city: string; zone: Zone };
type History = {
  label: string;
  values: Array<TrendRow | undefined>;
  zone: Zone;
};
const fmt = (x: number | undefined | null) => (x == null ? "—" : amount(x));
const pct = (x: number | undefined) =>
  x == null ? "—" : (x > 0 ? "+" : "") + x.toFixed(1) + "%";
const difference = (a?: number | null, b?: number | null) =>
  a == null || b == null ? "—" : (a > b ? "+" : "") + fmt(a - b);
const period = (q: string) => q.replace("S", " Q");
// Official records of these two name only the city.
const unmapped = ["新竹市", "嘉義市"];
// Rentals are not split by age, so naming the kind is enough.
const named = (g: Group) =>
  "「" + g.category + (ages.includes(g.age) ? " · " + g.age : "") + "」";
const preferred: Record<string, string> = {
  a: "大安區",
  f: "三重區",
  h: "桃園區",
  b: "西屯區",
  d: "東區",
  e: "左營區",
};
/** A long section. While it is closed its content does not exist yet. */
function Fold({
  title,
  hint,
  tall,
  open,
  set,
  children,
}: {
  title: string;
  /** Usual height in pixels when open, without padding, held until the section is laid out. */
  tall: number;
  hint?: ReactNode;
  open: boolean;
  set: (open: boolean) => void;
  children: () => ReactNode;
}) {
  return (
    <details
      className="tr-panel tr-fold"
      style={{ "--tall": tall + "px" } as CSSProperties}
      open={open}
      onToggle={(e) => {
        if (e.currentTarget.open !== open) set(e.currentTarget.open);
      }}
    >
      <summary>
        <h2>{title}</h2>
        {hint && <small>{hint}</small>}
      </summary>
      {open && children()}
    </details>
  );
}
function Select({
  name,
  value,
  list,
  set,
  className,
}: {
  className?: string;
  name: string;
  value: string;
  list: string[];
  set: (s: string) => void;
}) {
  return (
    <label className={className}>
      {name}
      <select value={value} onChange={(e) => set(e.target.value)}>
        {list.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}
function Plot({
  history,
  start,
  end,
  periods,
  early,
  empty,
}: {
  history: History[];
  start: number;
  end: number;
  periods: string[];
  /** Quarters where many trades are still to be registered. */
  early: boolean[];
  /** Shown when there is nothing to draw. */
  empty: ReactNode;
}) {
  const data = history
    .flatMap((h) => h.values.slice(start, end + 1))
    .filter((r) => r?.length === 7);
  if (!data.length) return <div className="tr-empty">{empty}</div>;
  const step = end - start > 12 ? 4 : 3;
  const max = Math.max(...data.map((r) => r![6]!)) * 1.08;
  const x = (i: number) =>
    start === end ? 350 : 80 + ((i - start) * 550) / (end - start);
  const y = (n: number) => 224 - (n / max) * 203;
  return (
    <svg
      className="tr-plot"
      viewBox="0 0 690 270"
      role="img"
      aria-label="各地中位數折線與首區四分位帶，數值見下表"
    >
      {[0, 0.25, 0.5, 0.75, 1].map((p) => (
        <g key={p}>
          <path d={"M74 " + y(max * p) + "h570"} stroke="var(--line)" />
          <text x={65} y={y(max * p) + 5} textAnchor="end">
            {fmt(Math.round(max * p))}
          </text>
        </g>
      ))}
      {history.map(({ values, label }, index) => (
        <g key={label} className={"tr-color" + index}>
          {values.map((r, i) => {
            if (!r || r.length !== 7 || i < start || i > end) return null;
            const prior = values[i - 1];
            return (
              <g key={i}>
                {prior?.length === 7 && i > start && (
                  <>
                    {index === 0 && (
                      <polygon
                        fill="currentColor"
                        opacity=".12"
                        points={[
                          [x(i - 1), y(prior[4])],
                          [x(i), y(r[4])],
                          [x(i), y(r[6])],
                          [x(i - 1), y(prior[6])],
                        ].join(" ")}
                      />
                    )}
                    <line
                      x1={x(i - 1)}
                      x2={x(i)}
                      y1={y(prior[5])}
                      y2={y(r[5])}
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeDasharray={["", "10 5", "4 4", "14 4 3 4"][index]}
                    />
                  </>
                )}
                <circle
                  cx={x(i)}
                  cy={y(r[5])}
                  r="5"
                  fill={early[i] ? "var(--tr-box)" : "currentColor"}
                  stroke="currentColor"
                  strokeWidth={early[i] ? 3 : 0}
                >
                  <title>
                    {label} · {periods[i]} · {fmt(r[5])}
                    {early[i] && " · 登錄未齊"}
                  </title>
                </circle>
              </g>
            );
          })}
        </g>
      ))}
      {periods.map(
        (q, i) =>
          i >= start &&
          i <= end &&
          (i === start ||
            i === end ||
            ((i - start) % step === 0 && end - i >= step - 1)) && (
            <text key={q} x={x(i)} y={254} textAnchor="middle">
              {q}
            </text>
          ),
      )}
    </svg>
  );
}
export default function Trends({ onSettled }: { onSettled?: () => void }) {
  const [manifest, setManifest] = useState<Manifest>(),
    [region, setRegion] = useState<City>(),
    [key, setKey] = useState("a"),
    [name, setName] = useState("大安區"),
    [rent, setRent] = useState(true),
    // Only what the reader chose. The rest follows the data of the district.
    [picked, setPicked] = useState<Partial<Group>>({}),
    [quality, setQuality] = useState<Quality>(),
    [pins, setPins] = useState<Picked[]>([]);
  // Long sections start closed on phones and keep their state between cities.
  const [folds, setFolds] = useState<Record<string, boolean>>({}),
    [wide] = useState(() => matchMedia("(min-width: 821px)").matches);
  const fold = (title: string, tall: number) => ({
    title,
    tall,
    open: folds[title] ?? wide,
    set: (open: boolean) => setFolds((now) => ({ ...now, [title]: open })),
  });
  // Quarters picked by the reader. Until then the longest useful range is shown.
  const [pickedStart, setStart] = useState(0),
    [pickedEnd, setEnd] = useState(-1),
    [failure, setFailure] = useState<"" | "network" | "version">(""),
    [retry, setRetry] = useState(0),
    [first, setFirst] = useState(0),
    [last, setLast] = useState(-1);
  useEffect(() => {
    const abort = new AbortController(),
      signal = AbortSignal.any([abort.signal, AbortSignal.timeout(15000)]);
    const load = async () => {
      setFailure("");
      const get = async (file: string) => {
        const r = await fetch("./trends/" + file, {
          signal,
          cache: "no-cache",
        });
        if (!r.ok) throw Error("下載失敗");
        return r;
      };
      const m =
        manifest || checkManifest(await (await get("index.json")).json());
      if (abort.signal.aborted) return;
      if (!manifest) setManifest(m);
      if (!quality)
        // The prices are still worth showing if only this file is missing.
        void get("quality.json")
          .then(async (r) => checkQuality(await r.arrayBuffer(), m))
          .then((q) => !abort.signal.aborted && setQuality(q))
          .catch(() => {});
      const city = await checkCity(
        await (
          await get(key + "-" + m.cities[key].sha256.slice(0, 16) + ".json")
        ).arrayBuffer(),
        m,
        key,
      );
      if (!abort.signal.aborted) {
        setName(preferred[key] ?? city.zones[0].name);
        setRegion(city);
      }
    };
    load().catch((e: Error) => {
      if (!abort.signal.aborted)
        setFailure(/版本/.test(e.message) ? "version" : "network");
    });
    return () => abort.abort();
  }, [key, retry]);
  const settled = !!region || !!failure;
  useEffect(() => {
    if (settled) onSettled?.();
  }, [settled]);
  const periods = manifest?.batches.map(period) ?? [],
    schoolYears = manifest?.schoolYears.map(String) ?? [];
  const zone = region?.zones.find((z) => z.name === name),
    unit = rent ? "元／月" : "萬元／坪",
    deal = rent ? "租賃" : "買賣";
  const newest = periods.length - 1,
    since = (rent: boolean) => (rent ? (manifest?.rentFrom ?? 0) : 0),
    low = since(rent);
  const resolve = (choice: Partial<Group>, kind = rent) =>
    zone && choose(zone, kind, choice, since(kind), newest - 1);
  const shown = resolve(picked),
    category = shown?.category ?? lease[0],
    bucket = shown?.age ?? ages[1];
  function pick(choice: Partial<Group>, kind = rent) {
    setRent(kind);
    // Pinned districts are compared on one group, so it must not follow the next district.
    const { category, age } = (pins.length && resolve(choice, kind)) || choice;
    setPicked({ category, age });
  }
  // The newest quarter holds a fraction of its trades, so the one before it is the default.
  const end = Math.max(low, pickedEnd < 0 ? newest - 1 : pickedEnd),
    start = Math.min(end, Math.max(low, pickedStart));
  const known = registered(quality, key, rent, end);
  const fresh = registered(quality, key, rent, newest);
  const early = periods.map((_, i) => {
    const n = registered(quality, key, rent, i);
    return n !== null && n < 0.8;
  });
  const view: Picked[] =
    zone && region
      ? [
          { zone, city: region.city },
          ...pins.filter((p) => p.zone.code !== zone.code),
        ]
      : [];
  const history = view.map(({ zone, city }) => ({
    label: city + zone.name,
    zone,
    values: series(zone, category, bucket, periods.length),
  }));
  const comparable = periods.flatMap((q, i) =>
    i >= start &&
    i <= end &&
    history.length > 1 &&
    history.every((h) => h.values[i]?.length === 7)
      ? [q]
      : [],
  );
  function reason(city: string, i: number, r?: TrendRow) {
    if (r) return r.length === 7 ? "可比較價格" : "10～29 件，只列件數";
    const meta = Object.values(manifest!.cities).find((m) => m.city === city)!;
    if (rent && meta.missingRent.includes(manifest!.batches[i]))
      return "當季缺租賃檔";
    if (unmapped.includes(city)) return "無可對應的分區行情";
    return "無資料或未滿 10 件";
  }
  // Called when the table is open or downloaded.
  const table = () =>
    history.flatMap(({ values, label, zone }, index) =>
      values.flatMap((r, i) =>
        i < start || i > end
          ? []
          : [
              [
                label,
                periods[i],
                fmt(r?.[3]),
                fmt(r?.[4]),
                fmt(r?.[5]),
                fmt(r?.[6]),
                pct(change(r, values[i - 1])),
                pct(change(r, values[i - 4])),
                zone.code,
                reason(view[index].city, i, r),
              ],
            ],
      ),
    );
  const right = last < 0 ? schoolYears.length - 1 : last;
  const summary = history.map(({ label, values, zone }) => [
    label,
    fmt(values[start]?.[5]),
    fmt(values[end]?.[5]),
    pct(change(values[end], values[start])),
    difference(values[end]?.[3], values[start]?.[3]),
    fmt(zone.schools[first]),
    fmt(zone.schools[right]),
    difference(zone.schools[right], zone.schools[first]),
  ]);
  const title = [
    "行政區",
    "交易季",
    "件數",
    "下四分位",
    "中位數",
    "上四分位",
    "季變化",
    "年變化",
    "區碼",
    "公開範圍",
  ];
  const columns = [
    "行政區",
    periods[start],
    periods[end],
    "期間變化",
    "登錄件數差",
    schoolYears[first] + " 學年",
    schoolYears[right] + " 學年",
    "國小數差",
  ];
  function visit(id: string) {
    if (id === key) return;
    setRegion(undefined);
    setName("");
    setKey(id);
  }
  function download() {
    const rows = [
      [category, bucket, unit, manifest!.boundary],
      title,
      ...table(),
      [],
      columns,
      ...summary,
      ["來源", "內政部實價登錄", "教育部國小名錄", "國土測繪中心鄉鎮市區界線"],
      [
        "分片版本",
        ...Object.values(manifest!.cities)
          .filter((v) => view.some((p) => v.city === p.city))
          .map((v) => v.sha256),
      ],
    ];
    const href = URL.createObjectURL(
      new Blob(
        [
          "\uFEFF",
          rows
            .map((row) =>
              row.map((c) => '"' + c.replaceAll('"', '""') + '"').join(","),
            )
            .join("\r\n"),
        ],
        { type: "text/csv;charset=utf-8" },
      ),
    );
    const a = document.createElement("a");
    a.href = href;
    a.download = "CityScope-全臺趨勢.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(href), 2000);
  }
  function grid(label: string, head: string[], rows: string[][]) {
    return (
      <div className="tr-scroll" tabIndex={0} role="region" aria-label={label}>
        <table aria-label={label}>
          <thead>
            <tr>
              {head.map((s, i) => (
                <th key={i}>{s}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                {row.map((s, j) => (
                  <td key={j}>{s}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  const medians =
    region?.zones.flatMap(
      (z) => series(z, category, bucket, periods.length)[end]?.[5] ?? [],
    ) ?? [];
  const max = Math.max(...medians, 1);
  function nothing() {
    if (!zone || !region) return;
    const priced = (z: Zone) =>
      groups(z, rent, low, newest).filter((g) => g.priced);
    const own = priced(zone);
    if (own.some((g) => g.category === category && g.age === bucket))
      return <p>這段期間沒有可公開的價格，請拉長起迄季。</p>;
    if (own.length)
      return (
        <>
          <p>
            {name}的{named({ category, age: bucket })}
            沒有一季滿 30 件，無法列出價格。
          </p>
          <button onClick={() => pick(own[0])}>改看{named(own[0])}</button>
        </>
      );
    const others = region.zones
      .map((z) => ({ name: z.name, quarters: priced(z)[0]?.priced ?? 0 }))
      .filter((z) => z.quarters)
      .sort((a, b) => b.quarters - a.quarters)
      .slice(0, 6);
    if (!others.length)
      return (
        <p>
          {region.city}
          {unmapped.includes(region.city)
            ? "的官方紀錄無法對應到行政區"
            : "目前沒有可公開" + deal + "價格的行政區"}
          ，請改選其他縣市。
        </p>
      );
    return (
      <>
        <p>
          {name}的{deal}沒有任何類型單季滿 30 件，無法列出價格。
          {region.city}價格較完整的行政區：
        </p>
        {others.map((z) => (
          <button
            key={z.name}
            onClick={() => {
              setName(z.name);
              if (!pins.length) setPicked({});
            }}
          >
            {z.name}
          </button>
        ))}
      </>
    );
  }
  return (
    <section className="tr-page">
      <div className="tr-head">
        <div>
          <p>
            全臺 22
            縣市可查國小名錄，具足夠樣本的行政區可比較相同類型住宅的成交分布與國小名錄變化。資料依城市載入。
          </p>
        </div>
        <button disabled={!zone} onClick={download}>
          <Download />
          下載比較 CSV
        </button>
      </div>
      {manifest && (
        <Select
          className="tr-city"
          name="縣市"
          value={manifest.cities[key].city}
          list={Object.values(manifest.cities).map((c) => c.city)}
          set={(city) =>
            visit(
              Object.entries(manifest.cities).find(
                ([, c]) => c.city === city,
              )![0],
            )
          }
        />
      )}
      {manifest && (
        <div className="tr-cities">
          {Object.entries(manifest.cities).map(([id, c]) => (
            <button
              key={id}
              aria-pressed={key === id}
              onClick={() => visit(id)}
            >
              {c.city}
            </button>
          ))}
        </div>
      )}
      {failure ? (
        <div role="alert">
          無法確認資料版本或連線。
          <button
            onClick={() => {
              // A page left open across an update cannot read the new files.
              if (failure === "version" && retry) return location.reload();
              setManifest(undefined);
              setQuality(undefined);
              setPins([]);
              setRetry(retry + 1);
            }}
          >
            重試並更新資料
          </button>
        </div>
      ) : !region || !zone || !manifest ? (
        <p role="status">正在核對城市資料…</p>
      ) : (
        <>
          <div className="tr-controls">
            <Select
              name="行政區"
              value={name}
              list={region.zones.map((z) => z.name)}
              set={setName}
            />
            <Select
              name="交易類別"
              value={deal}
              list={["租賃", "買賣"]}
              set={(s) => pick({}, s === "租賃")}
            />
            <Select
              name="住宅類型"
              value={category}
              list={rent ? lease : purchase}
              set={(s) => pick({ category: s })}
            />
            {!rent && (
              <Select
                name="成交屋齡"
                value={bucket}
                list={ages}
                set={(s) => pick({ category, age: s })}
              />
            )}
            <Select
              name="起季"
              value={periods[start]}
              list={periods.slice(low, end + 1)}
              set={(s) => setStart(periods.indexOf(s))}
            />
            <Select
              name="迄季"
              value={periods[end]}
              list={periods.slice(start)}
              set={(s) => setEnd(periods.indexOf(s))}
            />
          </div>
          {shown?.instead && (
            <p role="status">
              {name}的{named(shown.instead)}
              沒有可公開的價格，先顯示資料較完整的{named(shown)}。
            </p>
          )}
          {end === newest ? (
            <p className="tr-note" role="status">
              {periods[newest]} 剛公布，多數交易還沒登錄。
              {known !== null &&
                region.city +
                  "過去在這個階段，" +
                  deal +
                  "約只登錄最後件數的 " +
                  Math.round(known * 100) +
                  "%。"}
              件數和中位數都還會變。
            </p>
          ) : (
            pickedEnd < 0 && (
              <p>
                先顯示到 {periods[end]}。{periods[newest]}{" "}
                剛公布，多數交易還沒登錄，可在迄季選擇查看。
              </p>
            )
          )}
          <div className="tr-grid">
            <div className="tr-panel">
              <h2>
                {region.city} · {periods[end]}
              </h2>
              <svg
                className="tr-map"
                role="img"
                aria-label="中位數分區圖。可使用行政區選單切換。"
                viewBox={[
                  -8,
                  -8,
                  region.view[0] + 16,
                  region.view[1] + 16,
                ].join(" ")}
              >
                {region.zones
                  .slice()
                  .sort((a, b) => Number(a === zone) - Number(b === zone))
                  .map((z) => {
                    const value = series(z, category, bucket, periods.length)[
                      end
                    ]?.[5];
                    return (
                      <path
                        key={z.code}
                        d={z.path}
                        fillRule="evenodd"
                        stroke={z === zone ? "#ef8422" : "var(--tr-box)"}
                        strokeWidth={z === zone ? 2.5 : 1}
                        vectorEffect="non-scaling-stroke"
                        fill={value ? "#08769d" : "var(--line)"}
                        fillOpacity={value ? 0.24 + (0.76 * value) / max : 1}
                        onClick={() => setName(z.name)}
                      >
                        <title>
                          {z.name} · {fmt(value)} {unit}
                        </title>
                      </path>
                    );
                  })}
              </svg>
              <p>
                橘框為選區，藍色越深代表當季中位數越高。灰色無可公開價格。色階依各市縮放。
              </p>
              <button
                disabled={
                  pins.length === 3 ||
                  pins.some((p) => p.zone === zone || p.zone.code === zone.code)
                }
                onClick={() => {
                  setPins([...pins, { city: region.city, zone }]);
                  setPicked({ category, age: bucket });
                }}
              >
                <Plus />
                固定{name}比較 · {pins.length}/3
              </button>
            </div>
            <div className="tr-panel">
              <h2>
                <TrendingUp />
                {name} · {rent ? "租金" : "成交單價"}中位數
              </h2>
              <div className="tr-stats" aria-live="polite">
                <span>
                  {periods[end]} · {unit}
                  <strong>{fmt(history[0].values[end]?.[5])}</strong>
                </span>
                <span>
                  登錄件數<strong>{fmt(history[0].values[end]?.[3])}</strong>
                </span>
                <span>
                  年變化
                  <strong>
                    {pct(
                      change(
                        history[0].values[end],
                        history[0].values[end - 4],
                      ),
                    )}
                  </strong>
                </span>
              </div>
              <div className="tr-tags">
                {history.map(({ label }, i) => (
                  <b className={"tr-color" + i} key={label}>
                    {"ABCD"[i]} · {label}
                  </b>
                ))}
              </div>
              <Plot
                history={history}
                start={start}
                end={end}
                periods={periods}
                early={early}
                empty={nothing()}
              />
              <p>
                陰影為 A 區中間 50% 的價格範圍。
                {early.slice(start, end + 1).some(Boolean) &&
                  "空心點的季度登錄未齊。"}
                少於 10 筆不公開，10～29 筆僅列件數。缺季留白，不補零。
              </p>
            </div>
          </div>
          <div className="tr-tags">
            {pins.map(({ city, zone: z }) => (
              <button
                key={z.code}
                onClick={() =>
                  setPins(pins.filter((p) => p.zone.code !== z.code))
                }
              >
                移除 {city}
                {z.name}
                <X />
              </button>
            ))}
            <p>固定後切換城市或行政區，最多並列四區。</p>
          </div>
          <section className="tr-panel">
            <h2>兩期變化</h2>
            <div className="tr-controls">
              <Select
                name="國小起始學年"
                list={schoolYears.slice(0, right + 1)}
                value={schoolYears[first]}
                set={(s) => setFirst(schoolYears.indexOf(s))}
              />
              <Select
                name="國小結束學年"
                list={schoolYears.slice(first)}
                value={schoolYears[right]}
                set={(s) => setLast(schoolYears.indexOf(s))}
              />
            </div>
            <p>
              中位數（{unit}
              ）及件數採上方起迄季。國小以教育部學年度名錄按代碼去重，缺登記不推定為零。
            </p>
            {grid("兩期變化", columns, summary)}
          </section>
          <Fold
            {...fold("逐季明細", 673)}
            hint={periods[start] + " 至 " + periods[end] + " · " + unit}
          >
            {() => (
              <>
                <p>
                  季變化比上季，年變化比去年同季。分母採同一行政區、類型及屋齡的有效登錄件數。成交組成可能改變，無法由此推算個別住宅漲幅。
                </p>
                <p role="status">
                  {history.length > 1
                    ? "同房型、屋齡與季別，所有選區均有中位數的共同季度共 " +
                      comparable.length +
                      " 季" +
                      (comparable.length
                        ? "（" + comparable.join("、") + "）"
                        : "，請調整條件")
                    : "固定此區後再選其他區，可檢查共同季度。"}{" "}
                </p>
                {history.map((h, j) => (
                  <p key={h.zone.code}>
                    {h.label} · {periods[end]}
                    {"　"}
                    {reason(view[j].city, end, h.values[end])}
                  </p>
                ))}
                {grid("逐季明細", title, table())}
              </>
            )}
          </Fold>
          {quality ? (
            <Fold
              {...fold("這些數字有多可靠", 1633)}
              hint={
                fresh !== null && (
                  <>
                    {region.city} {periods[newest]} 的{deal}約只登錄最後件數的{" "}
                    {Math.round(fresh * 100)}%
                  </>
                )
              }
            >
              {() => (
                <TrendQuality
                  manifest={manifest}
                  quality={quality}
                  id={key}
                  region={region}
                  rent={rent}
                  periods={periods}
                />
              )}
            </Fold>
          ) : (
            <p>登錄完整度與涵蓋率尚未載入。</p>
          )}
          <Fold
            {...fold("全臺資料範圍", 665)}
            hint="22 縣市各有哪些資料、統計口徑"
          >
            {() => (
              <>
                <p>
                  行情統計 {periods[0]} 至 {periods.at(-1)}{" "}
                  任一季達門檻的區數，國小採 {schoolYears.at(-1)}{" "}
                  學年。缺少名錄紀錄時保留空值。設施、空品無共同歷史快照，通勤、費用及推薦僅限雙北試點。僅比較共同指標，不加權、不改動選址排名。其他圖層限原服務範圍，缺值不代表設施不存在。
                </p>
                {grid(
                  "城市涵蓋",
                  [
                    "城市",
                    "行政區",
                    "行情",
                    "國小",
                    "設施與公園",
                    "空品",
                    "交通、步行、格網",
                  ],
                  Object.entries(manifest.cities).map(([id, c]) => [
                    c.city,
                    String(c.zones),
                    c.samples +
                      " 區有件數 · " +
                      c.prices +
                      " 區有價格" +
                      (c.missingRent.length
                        ? " · 缺 " + c.missingRent.length + " 季租檔"
                        : ""),
                    c.schools + " 區有名錄",
                    ...Array(3).fill(
                      ["a", "f"].includes(id) ? "部分涵蓋" : "未整合",
                    ),
                  ]),
                )}
                <p>
                  交易季採民國年。住宅限住家用且無備註，買賣排除無法拆價的車位，租賃限已申報之有效租期。名錄不能代表學區或可入學名額。
                </p>
              </>
            )}
          </Fold>
          <p className="tr-sources">
            資料來源：
            <a href="https://plvr.land.moi.gov.tw/DownloadOpenData">
              內政部實價登錄
            </a>{" "}
            · <a href="https://data.gov.tw/dataset/6087">教育部國小名錄</a> ·{" "}
            <a href="https://maps.nlsc.gov.tw/">
              國土測繪中心 {manifest.boundary}
            </a>{" "}
            · <a href="./trends/index.json">批次清單</a> ·{" "}
            <a href="https://data.gov.tw/license">政府資料開放授權條款</a>
          </p>
        </>
      )}
    </section>
  );
}
