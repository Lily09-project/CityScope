import { useEffect, useMemo, useRef, useState } from "react";
import type { Data, Place, XY, prepare } from "./model.ts";
import { times, planner } from "./commuting.ts";
import { transitStops, dates } from "./transit.ts";
import {
  features,
  templates,
  defaults,
  rank,
  validate,
  cellFor,
  grid,
  type Cell,
  type Needs,
  type Ranked,
  type Status,
} from "./recommendation.ts";
import { parseRequest, modelChoice, modelPrompt } from "./request.ts";
import "./recommend.css";

type Props = {
  data: Data;
  spatial: ReturnType<typeof prepare>;
  places: Place[];
  onCompare: (points: Place[]) => void;
};
const statuses: Status[] = ["符合", "待確認", "不符合"];
const modes = {
  metro: "捷運＋步行",
  walk: "步行",
  bus: "22 公車＋步行",
  both: "大眾運輸",
};
const fmt = (v: number | null) =>
  v === null
    ? "待確認"
    : Number.isFinite(v)
      ? Math.round(v) + " m"
      : "搜尋範圍外";
const sample = "大安區，搭捷運到台北車站，單程 40 分鐘內，偏好公園和圖書館";
const delay = () => new Promise<void>((ok) => setTimeout(ok, 0));

function Heat({
  rows,
  pick,
  focus,
}: {
  rows: Ranked[];
  pick: (id: string) => void;
  focus: string;
}) {
  const xs = rows.map((r) => r.p.xy[0]),
    ys = rows.map((r) => r.p.xy[1]);
  const x = Math.min(...xs),
    y = Math.max(...ys),
    w = Math.max(...xs) - x,
    h = y - Math.min(...ys);
  const step = Math.min(
    ...[...new Set(xs)].filter((t) => t > x).map((t) => t - x),
    250,
  );
  return (
    <>
      <svg
        className="recGrid"
        viewBox={[-step, -step, w + step * 2, h + step * 2].join(" ")}
        role="img"
        aria-label="北向上，顏色由淺至深代表分數提高。可用右側清單選取"
      >
        {rows.map((r) => (
          <rect
            key={r.p.id}
            x={r.p.xy[0] - x - step * 0.45}
            y={y - r.p.xy[1] - step * 0.45}
            width={step * 0.9}
            height={step * 0.9}
            rx={step * 0.12}
            fill={
              r.score === null
                ? r.status === "不符合"
                  ? "#edb19a"
                  : "#b0bdca"
                : "hsl(173 56% " + (92 - r.score * 0.66) + "%)"
            }
            stroke={r.p.id === focus ? "#ffaf0a" : "transparent"}
            strokeWidth={step * 0.16}
            onClick={() => pick(r.p.id)}
          >
            <title>
              {r.p.name} · {r.score?.toFixed(1) ?? r.status}
            </title>
          </rect>
        ))}
      </svg>
      <small>北 ↑　淺綠至深綠 0–100　灰色待查　橘色排除</small>
    </>
  );
}

async function libraries(signal: AbortSignal) {
  const res = await fetch("./facilities.json", {
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
  });
  if (!res.ok) throw Error();
  const src = await res.json();
  const coords: XY[] = src.rows
    .filter((r: unknown[]) => r[0] === "圖書館")
    .map((r: number[]) => [r[2], r[3]]);
  if (!coords.length || !coords.every((v) => v.every(Number.isFinite)))
    throw Error();
  return { coords, date: String(src.version) };
}

export default function Recommend({ data, spatial, places, onCompare }: Props) {
  const areas = Object.keys(data.areas);
  const [draft, set] = useState(defaults),
    [applied, apply] = useState(defaults),
    [history, undo] = useState<Needs[]>([]);
  const [size, resize] = useState(100),
    [text, write] = useState(""),
    [note, tell] = useState(""),
    [message, say] = useState(""),
    [ai, aiBusy] = useState(false);
  const [proposal, propose] = useState<Needs | null>(null),
    [busy, setBusy] = useState(false);
  const [cells, update] = useState<Cell[]>([]),
    [prices, price] = useState<Record<string, number>>({});
  const [focus, select] = useState(""),
    [tab, changeTab] = useState<Status>("符合"),
    [top, limit] = useState(5);
  const [saved, save] = useState<Place[]>([]),
    [previous, remember] = useState<string>(""),
    [source, stamp] = useState("");
  const [lastKey, setLastKey] = useState("");
  const [preview, relax] = useState<Needs | null>(null);
  const pending = useRef<AbortController | null>(null),
    inference = useRef<AbortController | null>(null);
  const cancel = () => {
    pending.current?.abort();
    pending.current = null;
    setBusy(false);
  };
  const stopAI = () => {
    inference.current?.abort();
    inference.current = null;
    aiBusy(false);
  };
  useEffect(
    () => () => {
      pending.current?.abort();
      inference.current?.abort();
    },
    [],
  );
  function edit(patch: Partial<Needs>) {
    stopAI();
    propose(null);
    tell("");
    cancel();
    relax(null);
    say("條件已修改，請重新確認選址。");
    set({ ...draft, ...patch });
  }
  function reset() {
    edit(defaults);
    resize(100);
    undo([]);
    apply(defaults);
    write("");
    update([]);
    price({});
    save([]);
    select("");
    setLastKey("");
    say("");
    remember("");
  }
  function proposeText() {
    stopAI();
    const result = parseRequest(text, draft, areas);
    propose(result.questions.length ? null : result.n);
    tell(
      (result.questions.length ? result.questions : result.edits).join(" · "),
    );
  }
  async function suggest() {
    stopAI();
    propose(null);
    aiBusy(true);
    const controller = new AbortController();
    inference.current = controller;
    try {
      const prompt = modelPrompt(text);
      tell("只交給本機模型處理生活偏好，最長等候 15 秒。");
      const { askLocal } = await import("./localAI.ts");
      const name = modelChoice(await askLocal(prompt, controller.signal));
      if (controller.signal.aborted) return;
      propose({ ...draft, weights: templates[name] });
      tell(
        "模型建議「" +
          name +
          "」權重 " +
          templates[name].join(" / ") +
          "。僅調整偏好，必要條件保留。",
      );
    } catch {
      if (!controller.signal.aborted)
        tell(
          "本機模型未就緒、輸入缺少偏好或回應無效，請用本機規則或手動選模板。",
        );
    } finally {
      if (!controller.signal.aborted) aiBusy(false);
    }
  }
  const rows = useMemo(
    () => rank(cells, applied, prices),
    [cells, applied, prices],
  );
  const groups = statuses.map((s) => rows.filter((r) => r.status === s));
  const current = rows.find((r) => r.p.id === focus) ?? rows[0];
  function pick(id: string) {
    select(id);
    const r = rows.find((x) => x.p.id === id);
    if (r) {
      changeTab(r.status);
      if (groups[statuses.indexOf(r.status)].indexOf(r) >= top) limit(1000);
    }
  }
  async function run(n: Needs = draft) {
    const invalid = validate(n);
    if (invalid) {
      say(invalid);
      return;
    }
    cancel();
    stopAI();
    relax(null);
    setBusy(true);
    const c = new AbortController();
    pending.current = c;
    say("正在整理格心與圖層…");
    try {
      const key = JSON.stringify([
        size,
        n.area,
        !!n.minutes,
        n.destination,
        n.mode,
        n.time,
      ]);
      if (lastKey === key && cells.length) {
        const old =
          applied.cost === n.cost && applied.unit === n.unit ? prices : {};
        const best = rank(cells, n, old)[0];
        remember(
          groups[0].length +
            " 處符合" +
            (groups[0][0] ? "，首選 " + groups[0][0].p.name : ""),
        );
        price(old);
        apply(n);
        select(best.p.id);
        changeTab(best.status);
        limit(5);
        say("已比較 " + cells.length + " 處 · 沿用前次格心，已更新排名");
        return;
      }
      const points = size ? grid(data, n.area, size) : places;
      if (!points.length) throw Error("此範圍無可用格心");
      const target = transitStops.find((x) => x.id === n.destination);
      const [lib, walk] = await Promise.all([
        libraries(c.signal).catch(() => null),
        n.minutes
          ? import("./walk.ts").then((m) => m.loadWalk()).catch(() => null)
          : null,
        spatial.tiles?.load(
          !size && points.some((p) => p.kind === "pin")
            ? spatial.tiles.all
            : points.flatMap((p) => spatial.tiles!.ids(p.xy, 536)),
        ),
      ]);
      if (c.signal.aborted) return;
      const find = walk && planner(walk);
      const out: Cell[] = [];
      for (const p of points) {
        const trip =
          find && target ? find(p, n.time, n.mode).route(target) : null;
        out.push(
          cellFor(
            spatial.inspect(p),
            lib?.coords ?? null,
            trip && typeof trip !== "string" && !trip.estimated
              ? trip.seconds
              : null,
          ),
        );
        if (out.length % (find ? 1 : 12) === 0) {
          say("評估格心 " + out.length + " / " + points.length);
          await delay();
          if (c.signal.aborted) return;
        }
      }
      const values =
        applied.cost !== n.cost || applied.unit !== n.unit ? {} : prices;
      if (rows.length)
        remember(
          groups[0].length +
            " 處符合" +
            (groups[0][0]
              ? "，首選 " +
                groups[0][0].p.name +
                " · " +
                groups[0][0].score?.toFixed(1)
              : ""),
        );
      const best = rank(out, n, values)[0];
      setLastKey(
        lib && (!n.minutes || walk) && out.every((c) => c.metrics[3] !== null)
          ? key
          : "",
      );
      stamp(lib?.date ?? "未載入");
      price(values);
      apply(n);
      set(n);
      update(out);
      select(best.p.id);
      changeTab(best.status);
      save([]);
      limit(5);
      say(
        [
          "已比較 " + out.length + " 處",
          n.minutes && !walk ? "路網未載入" : "",
          !lib ? "圖書館資料未載入" : "",
        ]
          .filter(Boolean)
          .join(" · "),
      );
    } catch (e) {
      if (!c.signal.aborted)
        say(e instanceof Error ? e.message : "載入失敗，請重試");
    } finally {
      if (!c.signal.aborted) setBusy(false);
    }
  }
  const numeric = (
    key: "budget" | "minutes" | "park" | "library" | "metro",
    label: string,
    max: number,
  ) => (
    <label key={key}>
      {label}
      <input
        type="number"
        min={0}
        max={max}
        placeholder="不限"
        value={draft[key] || ""}
        onChange={(e) => edit({ [key]: Number(e.target.value) })}
      />
    </label>
  );
  const visible = groups[statuses.indexOf(tab)];
  const alternatives = preview
    ? rank(cells, preview, prices).filter((x) => x.status === "符合")
    : [];
  return (
    <section className="rec">
      <div className="recIntro">
        <p>以實際格心比較周邊條件。私人報價只在本頁使用，離開後清除。</p>
        <button onClick={reset}>重設選址</button>
      </div>
      <details className="recAsk" open>
        <summary>描述需求 · 選址助理</summary>
        <textarea
          value={text}
          maxLength={240}
          autoComplete="off"
          spellCheck={false}
          placeholder={sample}
          aria-label="描述選址需求"
          onChange={(e) => {
            stopAI();
            propose(null);
            tell("");
            write(e.target.value);
          }}
        />
        <div className="recRow">
          <button
            onClick={() => {
              stopAI();
              tell("");
              propose(null);
              write(sample);
            }}
          >
            填入範例
          </button>
          <button onClick={proposeText}>解析條件</button>
          {ai ? (
            <button
              onClick={() => {
                stopAI();
                tell("已取消建議");
              }}
            >
              取消建議
            </button>
          ) : (
            <button onClick={suggest}>本機 AI 建議偏好</button>
          )}
          {history.length > 0 && (
            <button
              onClick={() => {
                edit(history.at(-1)!);
                undo(history.slice(0, -1));
              }}
            >
              復原建議
            </button>
          )}
        </div>
        <small>
          解析使用本機規則。AI
          僅接收預設偏好詞，需已有可用模型。兩者都要確認才會套用。
        </small>
        <p role="status">{note}</p>
        {proposal && (
          <button
            onClick={() => {
              undo([...history, draft]);
              edit(proposal);
            }}
          >
            套用到表單
          </button>
        )}
      </details>
      <div className="recColumns">
        <section>
          <h2>01　需求條件</h2>
          <label>
            掃描範圍
            <select
              value={size}
              onChange={(e) => {
                edit({});
                resize(+e.target.value);
              }}
            >
              <option value={100}>250 m · 最多 100 格</option>
              <option value={1000}>100 m · 最多 1,000 格</option>
              <option value={0}>已選地點（最多四處）</option>
            </select>
          </label>
          {size > 0 && (
            <label>
              試辦區
              <select
                value={draft.area}
                onChange={(e) => edit({ area: e.target.value })}
              >
                {areas.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
          )}
          <h3>必要條件</h3>
          <small>留空或 0 表示不限。費用請按實際報價填寫。</small>
          <div className="recPair">
            <label>
              費用
              <select
                value={draft.cost}
                onChange={(e) =>
                  edit({ cost: e.target.value as Needs["cost"] })
                }
              >
                <option>月租</option>
                <option>總支出</option>
              </select>
            </label>
            <label>
              口徑
              <select
                value={draft.unit}
                onChange={(e) =>
                  edit({ unit: e.target.value as Needs["unit"] })
                }
              >
                <option>整戶</option>
                <option>每人</option>
              </select>
            </label>
            {numeric("budget", "上限（元）", 10000000)}
            <label>
              預算邊界
              <select
                value={+draft.under}
                onChange={(e) => edit({ under: !!+e.target.value })}
              >
                <option value={0}>含上限</option>
                <option value={1}>低於</option>
              </select>
            </label>
            {numeric("minutes", "單程（分）", 360)}
            <label>
              時間邊界
              <select
                value={+draft.exclusive}
                onChange={(e) => edit({ exclusive: !!+e.target.value })}
              >
                <option value={0}>含上限</option>
                <option value={1}>不到</option>
              </select>
            </label>
          </div>
          {draft.minutes > 0 && (
            <>
              <label>
                目的地
                <select
                  value={draft.destination}
                  onChange={(e) => edit({ destination: e.target.value })}
                >
                  {transitStops.map((p, i) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                      {i >= 10 ? " · " + p.id : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                出發
                <select
                  value={draft.time}
                  onChange={(e) => edit({ time: +e.target.value })}
                >
                  {times.map((t, i) => (
                    <option key={t} value={i}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                交通
                <select
                  value={draft.mode}
                  onChange={(e) =>
                    edit({ mode: e.target.value as Needs["mode"] })
                  }
                >
                  {Object.entries(modes).map(([m, v]) => (
                    <option key={m} value={m}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <small>
                使用試辦班表與步行路網，含純步行方案。無路線或班距估算列待確認。
              </small>
            </>
          )}
          <details>
            <summary>設施直線距離上限（公尺）</summary>
            {numeric("metro", "捷運（最多 1,500）", 1500)}
            {numeric("park", "公園（最多 1,200）", 1200)}
            {numeric("library", "圖書館（最多 1,500）", 1500)}
          </details>
          <h3>偏好權重</h3>
          <div className="recRow">
            {Object.entries(templates).map(([k, w]) => (
              <button
                key={k}
                aria-pressed={String(w) === String(draft.weights)}
                onClick={() => edit({ weights: w })}
              >
                {k}
              </button>
            ))}
          </div>
          <div className="recPair">
            {features.map((label, i) => (
              <label key={i}>
                {label}
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={draft.weights[i]}
                  onChange={(e) =>
                    edit({
                      weights: draft.weights.map((v, j) =>
                        j === i ? +e.target.value : v,
                      ),
                    })
                  }
                />
              </label>
            ))}
          </div>
          <small>新北部分資料缺漏。若只看單車，可手動把其餘權重設為 0。</small>
          {busy ? (
            <button
              className="recGo"
              onClick={() => {
                cancel();
                say("已取消，保留上次結果");
              }}
            >
              取消計算
            </button>
          ) : (
            <button className="recGo" onClick={() => run()}>
              確認選址
            </button>
          )}
          <p role="status">{message}</p>
          {cells.length > 0 && draft !== applied && (
            <small>下方仍顯示前次確認的結果。</small>
          )}
        </section>
        <section>
          <h2>02　適合度分布</h2>
          {current ? (
            <>
              <Heat rows={rows} pick={pick} focus={current.p.id} />
              <h3>{current.p.name}</h3>
              <p>
                {current.status}　<strong>{current.score?.toFixed(1)}</strong>
              </p>
              <p>
                {current.fail.join(" · ")}{" "}
                {current.missing.length
                  ? "待查 " + current.missing.join("、")
                  : ""}
              </p>
              <small>
                {current.area} ·{" "}
                {current.p.ll.map((x) => x.toFixed(5)).join(", ")}
              </small>
              <label>
                {applied.unit}
                {applied.cost}（元／月）
                <input
                  type="number"
                  min={1}
                  max={10000000}
                  autoComplete="off"
                  disabled={busy}
                  value={current.price || ""}
                  onChange={(e) =>
                    price({ ...prices, [current.p.id]: Number(e.target.value) })
                  }
                />
              </label>
              <small>
                僅供試算，格心無個別物件報價。修改上方口徑並重算會清除金額。
              </small>
              <p>
                捷運 {fmt(current.metro)} · 公園 {fmt(current.park)} · 圖書館{" "}
                {fmt(current.library)}
              </p>
              {!!applied.minutes && (
                <p>
                  {times[applied.time]} · {modes[applied.mode]}至
                  {transitStops.find((s) => s.id === applied.destination)?.name}{" "}
                  ·{" "}
                  {current.seconds === null
                    ? "待確認"
                    : Math.floor(current.seconds / 60) +
                      " 分 " +
                      (current.seconds % 60) +
                      " 秒"}
                  （{dates[applied.time === 3 ? 1 : 0]}）
                </p>
              )}
              <h3>評分依據</h3>
              {current.score !== null &&
                (() => {
                  const scored = features
                    .map((name, i) => ({
                      name,
                      value: current.values[i] ?? 0,
                      weight: applied.weights[i],
                      pts: current.points[i] ?? 0,
                    }))
                    .filter((f) => f.weight > 0);
                  const plus = scored.toSorted((a, b) => b.pts - a.pts)[0],
                    weak = scored.toSorted((a, b) => a.value - b.value)[0];
                  return (
                    <p>
                      加分最多為{plus.name}（{plus.pts.toFixed(1)} 分）
                      {scored.length > 1 && weak.name !== plus.name
                        ? "，相對弱項為" +
                          weak.name +
                          "（原始 " +
                          weak.value.toFixed(1) +
                          " 分）"
                        : ""}
                      。
                    </p>
                  );
                })()}
              {features.map((f, i) =>
                !applied.weights[i] ? null : (
                  <div key={i} className="recFactor">
                    <span>{f}</span>
                    <meter
                      min={0}
                      max={100}
                      value={current.values[i] ?? 0}
                      aria-label={f}
                    />
                    <span>
                      {current.values[i]?.toFixed(1) ?? "缺"} ×{" "}
                      {applied.weights[i]} /{" "}
                      {applied.weights.reduce((a, b) => a + b)} ={" "}
                      {current.points[i]?.toFixed(2) ?? "待查"}
                    </span>
                  </div>
                ),
              )}
              <small>
                各項加總，排序使用完整精度。圖書館按最近標記距離線性遞減至 1,500
                公尺得零，其餘沿用既有分項。資料缺漏保留待確認。
              </small>
              <p>
                <a href="#/data">資料與方法</a> ·{" "}
                <a href="#/trends">區域行情</a>
              </p>
              <small>
                臺北 {data.checked.slice(0, 10)} · 圖書館 {source}
                （OSM）。格心只代表抽樣位置，可能在河道或無住宅區，現況請另查。
              </small>
            </>
          ) : (
            <>
              <div className="recEmpty">
                選擇行政區和偏好後，按「確認選址」。
                <br />
                系統會從行政區外框中心向外取樣，僅保留區內格心。
              </div>
              <p>先看周邊，再填條件</p>
              <small>
                想比較已知物件，可在探索地圖加入最多四處，掃描範圍改為「已選地點」。費用不會從區域中位數推估。
              </small>
            </>
          )}
        </section>
        <section>
          <h2>03　候選清單</h2>
          {previous && <small>上次結果 · {previous}</small>}
          {rows.length ? (
            <>
              <div className="recRow">
                {statuses.map((s, i) => (
                  <button
                    key={s}
                    aria-pressed={tab === s}
                    onClick={() => {
                      changeTab(s);
                      limit(5);
                    }}
                  >
                    {s} {groups[i].length}
                  </button>
                ))}
              </div>
              <label>
                顯示
                <select value={top} onChange={(e) => limit(+e.target.value)}>
                  <option value={5}>前 5 處</option>
                  <option value={10}>前 10 處</option>
                  <option value={1000}>全部</option>
                </select>
              </label>
              {!visible.length && <p>此分類沒有候選地點。</p>}
              <div className="recList">
                {visible.slice(0, top).map((r, i) => (
                  <button
                    key={r.p.id}
                    aria-pressed={current.p.id === r.p.id}
                    onClick={() => pick(r.p.id)}
                  >
                    <span>
                      {i + 1}　{r.p.name}
                    </span>
                    <strong>
                      {r.score?.toFixed(1) ?? r.fail[0] ?? "缺 " + r.missing[0]}
                    </strong>
                  </button>
                ))}
              </div>
              <button
                disabled={saved.length >= 4 && !saved.includes(current.p)}
                onClick={() =>
                  save(
                    saved.includes(current.p)
                      ? saved.filter((x) => x !== current.p)
                      : [...saved, current.p],
                  )
                }
              >
                {saved.includes(current.p) ? "移除本點" : "加入本點比較"} ·{" "}
                {saved.length}/4
              </button>
              {saved.length > 0 && (
                <>
                  <small>{saved.map((p) => p.name).join("、")}</small>
                  <button onClick={() => onCompare(saved)}>
                    取代已選地點並比較
                  </button>
                </>
              )}
              <details open={!groups[0].length}>
                <summary>放寬一項條件</summary>
                <small>各原因可能重疊。調整預算時請同步確認費用權重。</small>
                <div className="recRow">
                  {(
                    [
                      ["budget", "預算", 1000],
                      ["minutes", "通勤", 5],
                      ["metro", "捷運", 100],
                      ["park", "公園", 100],
                      ["library", "圖書館", 100],
                    ] as const
                  ).map(([key, name, inc]) => {
                    const alt = { ...applied, [key]: applied[key] + inc };
                    const rejected = rows.filter((r) =>
                      r.fail.some((x) =>
                        key === "budget"
                          ? /超支|預算/.test(x)
                          : x.includes(name),
                      ),
                    ).length;
                    return !applied[key] || validate(alt) ? null : (
                      <button key={key} onClick={() => relax(alt)}>
                        {name} +{inc}（排除 {rejected}）
                      </button>
                    );
                  })}
                </div>
                {preview && (
                  <>
                    <p>
                      預覽符合 {alternatives.length} 處 ·{" "}
                      {alternatives
                        .slice(0, 3)
                        .map((r) => r.p.name)
                        .join("、")}
                    </p>
                    <button
                      onClick={() => {
                        set(preview);
                        apply(preview);
                        relax(null);
                        changeTab("符合");
                        select(alternatives[0]?.p.id ?? "");
                        say("已套用放寬條件");
                      }}
                    >
                      同意並套用
                    </button>
                  </>
                )}
              </details>
            </>
          ) : (
            <p>符合、待確認與不符合會分開列出，點選可查看計分與排除原因。</p>
          )}
        </section>
      </div>
    </section>
  );
}
