import { moving } from "./budget.ts";
import { costs, familyRank, seconds, updateNote } from "./plans.ts";
import { Corridor } from "./Corridor.tsx";
import { Costs } from "./Costs.tsx";
import { useEffect, useState, useMemo } from "react";
import { loadWalk, type Walk, type WalkCell } from "./walk.ts";
import { dates, transitStops, version } from "./transit.ts";
import { readCommute, writeCommute } from "./commuteShare.ts";
import {
  planner,
  assess,
  rankPair,
  suggestLimits,
  monthlyTrip,
  timeMargin,
  times,
  hours,
  type Goal,
  type Point,
  type Mode,
  type Result,
} from "./commuting.ts";
import type { Place } from "./model.ts";
import JourneyMap from "./JourneyMap.tsx";
import "./commute.css";
const modes = {
  both: "步行＋大眾運輸",
  metro: "步行＋捷運",
  bus: "步行＋公車",
  walk: "只步行",
};
const cuts = [15, 30, 45, 60];
const standardLabels = ["公司", "學校", "家人"];
const letters = "ABCD";
const duration = (s: number) => Math.floor(s / 60) + " 分 " + (s % 60) + " 秒";
function Margin({ seconds }: { seconds: number | null }) {
  if (seconds === null) return null;
  return (
    <span className="tripMargin">
      {seconds === 0
        ? "剛好達上限"
        : seconds > 0
          ? "還有 " + duration(seconds)
          : "超出 " + duration(-seconds)}
    </span>
  );
}
const time = (s: number) =>
  [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
const station = (i: number) => transitStops[i];
const goal = (i: number): Goal => ({
  point: station([5, 4, 7][i]),
  limit: [45, 30, 60][i],
  required: i !== 2,
  weekly: [5, 2, 1][i],
  time: 0,
});
const key = (p: Point) => p.ll.join(",");
const publicStop = (p: Point) =>
  !p.private && transitStops.find((s) => key(s) === key(p));
function init(g: Walk) {
  const link = readCommute(location.hash.split("?")[1] ?? "", g.version);
  const ok = link?.usable;
  return {
    origins: ok ? (link.origins as Point[]) : [station(0), station(1)],
    goals: ok
      ? link.goals.map((t, i) => ({ ...goal(i), point: t.point, time: t.time }))
      : [goal(0)],
    mode: ok ? link.mode : ("both" as Mode),
    link,
    stale:
      !!link && (!ok || !!link.missing.length || !!link.over || link.reset),
  };
}
export default function Commute({
  places,
  pins,
}: {
  places: Place[];
  pins: Place[];
}) {
  const [hash, updateHash] = useState(location.hash);
  useEffect(() => {
    const sync = () => updateHash(location.hash);
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  const [data, set] = useState<Walk>(),
    [error, fail] = useState(false),
    [retry, again] = useState(0);
  useEffect(() => {
    let active = true;
    fail(false);
    loadWalk().then(
      (g) => {
        if (active) set(g);
      },
      () => {
        if (active) fail(true);
      },
    );
    return () => {
      active = false;
    };
  }, [retry]);
  if (error)
    return (
      <div role="alert" className="card">
        通勤路網載入失敗或版本不符。生活圈仍可使用。{" "}
        <button onClick={() => again((n) => n + 1)}>重試通勤資料</button>
      </div>
    );
  return data ? (
    <Study key={hash} g={data} places={places} pins={pins} />
  ) : (
    <p role="status">正在核對路網與班表版本…</p>
  );
}
function Study({
  g,
  places,
  pins,
}: {
  g: Walk;
  places: Place[];
  pins: Place[];
}) {
  const [first] = useState(() => init(g));
  const [stale, review] = useState(first.stale);
  const [origins, setOrigins] = useState<Point[]>(first.origins);
  const [general, setGeneral] = useState<Goal[]>(first.goals);
  const [dual, setDual] = useState(false);
  const [fair, sortFair] = useState(false);
  const [days, setDays] = useState<[number, number]>([20, 20]);
  const [school, setSchool] = useState(goal(2));
  const [family, setFamily] = useState(false);
  const [back, setBack] = useState([-1, -1]);
  const [fixed, setFixed] = useState("0"),
    [savings, setSavings] = useState("0");
  const [notice, setNotice] = useState("");
  const [income, setIncome] = useState("");
  const [expenses, setExpenses] = useState<Record<string, string[]>>({});
  const [showTimes, toggleTimes] = useState(false);
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [fares, setFares] = useState(["", ""]);
  const [qualifiedOnly, filterQualified] = useState(false);
  const [pair, setPair] = useState<[Goal, Goal]>(() => [
    { ...goal(0), limit: 40 },
    { ...goal(1), limit: 40 },
  ]);
  const goals = dual ? pair : general;
  const labels = dual ? ["第一人", "第二人"] : standardLabels;
  const [mode, travel] = useState<Mode>(first.mode),
    [activeChoice, choose] = useState(0),
    [target, pick] = useState(0),
    [limit, cut] = useState(45);
  const [link, share] = useState("");
  const [selection, setSelection] = useState<{
    home: Point;
    goal: Goal;
    cell: WalkCell;
  } | null>(null);
  const options = useMemo(() => {
    const list: Point[] = [
      ...transitStops,
      ...places.map((p) => ({ ...p, private: p.kind === "pin" })),
      ...g.places.map((p) => ({ ...p, id: "walk" + p.name })),
    ];
    return list.filter((p, i) => list.findIndex((s) => s.id === p.id) === i);
  }, [places, g]);
  const make = useMemo(() => planner(g), [g]);
  const matrix = useMemo(
    () =>
      origins.map((o) =>
        goals.map((v) => make(o, v.time, mode).route(v.point)),
      ),
    [origins, goals, mode, make],
  );
  const { ranking, rows, total, covered, common } = useMemo(
    () => assess(matrix, goals),
    [matrix, goals],
  );
  const pairRanking = useMemo(
    () => (dual ? rankPair(matrix, pair, fair) : []),
    [dual, matrix, pair, fair],
  );
  const returns = useMemo(
    () =>
      dual
        ? origins.map((home) =>
            pair.map((goal, j) =>
              back[j] < 0 ? null : make(goal.point, back[j], mode).route(home),
            ),
          )
        : [],
    [dual, origins, pair, mode, make, back],
  );
  const schoolTrips = useMemo(
    () =>
      dual && family
        ? origins.map((o) => make(o, school.time, mode).route(school.point))
        : [],
    [dual, family, origins, make, school],
  );
  const familyRows =
    family && dual
      ? familyRank(
          matrix.map((r, i) => [...r, schoolTrips[i]]),
          [...pair, school].map((g) => g.limit),
        )
      : [];
  const suggestion =
    dual && !pairRanking.length ? suggestLimits(matrix, pair) : undefined;
  const filtering = dual && qualifiedOnly;
  const eligible = useMemo(
    () => new Set(pairRanking.map((r) => r.i)),
    [pairRanking],
  );
  const visibleRows = filtering ? rows.filter((r) => eligible.has(r.i)) : rows;
  const fallback = filtering && !eligible.has(activeChoice);
  const active = fallback ? (pairRanking[0]?.i ?? activeChoice) : activeChoice;
  const origin = origins[active];
  const d = goals[target];
  const windows = useMemo(
    () =>
      showTimes && d && origin
        ? times.map((_, i) => make(origin, i, mode).route(d.point))
        : [],
    [showTimes, d, origin, mode, make],
  );
  const relaxed = dual
    ? rankPair(
        matrix,
        [
          { ...pair[0], limit: Math.min(360, pair[0].limit + 10) },
          { ...pair[1], limit: Math.min(360, pair[1].limit + 10) },
        ],
        fair,
      )
    : [];
  const clicked =
    selection?.home === origin && selection.goal === d ? selection.cell : null;
  const cell = (value: WalkCell | null) =>
    setSelection(value ? { home: origin, goal: d, cell: value } : null);
  const highlights = useMemo(() => {
    return {
      homes: origins.map((home, i) =>
        filtering && !eligible.has(i) ? null : home,
      ),
      eligible,
      destinations: pair.map((v) => v.point),
    };
  }, [origins, filtering, eligible, pair]);
  const current = useMemo(
    () => make(origin, d.time, mode),
    [make, origin, d.time, mode],
  );
  const grid = useMemo(() => current.grid(), [current]);
  const [band,setBand]=useState(0)
  const cells = useMemo(
    () =>
      grid
        .filter((c) => c.seconds <= limit * 60 && (!band || (c.seconds <= band*60 && (band===15 || c.seconds>(band-15)*60))))
        .sort((a, b) => a.seconds - b.seconds),
    [grid, limit, band],
  );
  const longest = dual
    ? Math.max(
        1,
        ...pair.map((g) => g.limit * 60),
        ...matrix.flatMap((row) =>
          row.map((r) => (typeof r === "string" ? 0 : r.seconds)),
        ),
      )
    : 1;
  const end = useMemo(
    () =>
      clicked ? { name: "所選格心", ll: clicked.ll, id: "cell" } : d.point,
    [clicked, d],
  );
  const result = useMemo(
    () => (clicked ? current.route(end, clicked.via) : matrix[active][target]),
    [current, clicked, end, matrix, active, target],
  );
  const update = (i: number, patch: Partial<Goal>) => {
    if (dual)
      setPair(([a, b]) =>
        i === 0 ? [{ ...a, ...patch }, b] : [a, { ...b, ...patch }],
      );
    else setGeneral((g) => g.map((v, k) => (k === i ? { ...v, ...patch } : v)));
    cell(null);
    share("");
  };
  const reset = () => {
    cell(null);
    share("");
    choose(0);
    pick(0);
  };
  const chooser = (title: string, p: Point, change: (v: Point) => void) => (
    <select
      aria-label={title}
      value={p.id}
      onChange={(e) => change(options.find((o) => o.id === e.target.value)!)}
    >
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.name}
          {o.private ? " · 私人" : ""}
        </option>
      ))}
    </select>
  );
  function publish() {
    const from = origins.flatMap((p) => publicStop(p) || []);
    const to = goals.flatMap((t) => {
      const point = publicStop(t.point);
      return point ? [{ point, time: t.time }] : [];
    });
    if (!from.length || !to.length) {
      share("需要至少一個可分享的公開車站起點和終點。");
      return;
    }
    const url =
      location.origin +
      location.pathname +
      "#/commute?" +
      writeCommute(from, to, mode, g.version);
    share(url);
    navigator.clipboard?.writeText(url).catch(() => {});
  }
  function csv() {
    const rows = [
      [
        "起點",
        "終點",
        "服務日",
        "出發",
        "運具",
        "單程秒數",
        "資料性質",
        "路網",
        "班表",
      ],
    ];
    for (const o of origins.filter(publicStop))
      for (const t of goals.filter((x) => publicStop(x.point))) {
        const r = make(o, t.time, mode).route(t.point);
        rows.push([
          o.name,
          t.point.name,
          dates[t.time === 3 ? 1 : 0],
          times[t.time],
          modes[mode],
          typeof r === "string" ? "" : String(r.seconds),
          typeof r === "string"
            ? r
            : r.estimated
              ? "班距估算"
              : "步行或班表試算",
          g.version,
          version,
        ]);
      }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\ufeff" + rows.map((r) => r.join(",")).join("\r\n")], {
        type: "text/csv",
      }),
    );
    a.download = "CityScope-commute.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  if (stale)
    return (
      <section className="card">
        {first.link?.usable
          ? "這份連結有部分內容無法使用，尚未套用。"
          : "這份連結的路網、班表或站點已變更，沒有可載入的行程。"}
        {!!first.link?.missing.length && (
          <p>找不到站點：{first.link.missing.slice(0, 7).join("、")}</p>
        )}
        {!!first.link?.over && (
          <p>超過 4 個起點或 3 個目的地，多出 {first.link.over} 個不會載入。</p>
        )}
        {first.link?.reset && <p>運具或出發時段無法辨識，會改用預設值。</p>}
        {first.link?.usable && (
          <button onClick={() => review(false)}>載入可用站點</button>
        )}
        <button
          onClick={() => {
            history.replaceState(history.state, "", "#/commute");
            review(false);
          }}
        >
          改看目前範例
        </button>
      </section>
    );
  return (
    <section className="journeys">
      {first.link?.usable && !!first.link.changed.length && (
        <p role="status">
          連結建立後，{first.link.changed.join("、")}
          已更新。時間依目前資料重新計算，可能與對方看到的不同。
        </p>
      )}
      <p>
        雙北試辦 · 歷史班表試算，非即時預報。比較 4 個起點至 3
        個目的地，與生活圈分數分開計算。
      </p>
      <button
        type="button"
        aria-pressed={dual}
        onClick={() => {
          reset();
          setDual(!dual);
        }}
      >
        雙人通勤選址
      </button>
      {dual && (
        <p>
          選擇候選住所與兩人的工作地點，可各自設定出發時窗和單程上限。下方可切換公平排序或試算月費。沒有符合的住所時，可先查看建議再決定是否套用。
        </p>
      )}
      {dual && pins.length > 0 && (
        <button
          onClick={() => {
            reset();
            setOrigins(pins);
          }}
        >
          載入收藏住所（{pins.length}）
        </button>
      )}
      <div className="tripBar">
        <select
          aria-label="運具"
          value={mode}
          onChange={(e) => {
            travel(e.target.value as Mode);
            cell(null);
            share("");
          }}
        >
          {Object.entries(modes).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <button
          onClick={() => {
            reset();
            setOrigins(
              places.map((p) => ({ ...p, private: p.kind === "pin" })),
            );
          }}
        >
          帶入地圖選點
        </button>
        <button
          onClick={() => {
            reset();
            setDual(false);
            setOrigins([station(0)]);
            setGeneral([{ ...goal(0), point: station(1) }]);
            travel("walk");
          }}
        >
          跨河步行
        </button>
        <button
          onClick={() => {
            reset();
            setDual(false);
            setOrigins([station(10)]);
            setGeneral([{ ...goal(0), point: station(12) }]);
            travel("bus");
          }}
        >
          22 路公車
        </button>
        <button
          onClick={() => {
            reset();
            setDual(false);
            setOrigins([station(0), station(1)]);
            setGeneral([goal(0)]);
            travel("both");
          }}
        >
          捷運轉乘
        </button>
      </div>
      <div className="tripGrid">
        <div className="tripForm">
          <h2>{dual ? "候選住所" : "從哪裡出發？"}</h2>
          {origins.map((o, i) => (
            <div className="tripOrigin" key={i}>
              <button
                aria-pressed={i === active}
                onClick={() => {
                  choose(i);
                  cell(null);
                }}
              >
                {letters[i]}
              </button>
              {chooser("起點 " + letters[i], o, (p) => {
                setOrigins(origins.map((v, k) => (i === k ? p : v)));
                choose(i);
                cell(null);
                share("");
              })}
              {origins.length > 1 && (
                <button
                  aria-label={"移除起點 " + letters[i]}
                  onClick={() => {
                    reset();
                    setOrigins(origins.filter((_, k) => k !== i));
                  }}
                >
                  ×
                </button>
              )}
            </div>
          ))}
          {origins.length < 4 && (
            <button
              onClick={() => {
                setOrigins([
                  ...origins,
                  transitStops.find(
                    (s) => !origins.some((v) => key(v) === key(s)),
                  )!,
                ]);
                share("");
              }}
            >
              ＋ 起點
            </button>
          )}
          <h2>{dual ? "兩人的工作地點" : "要去哪裡？"}</h2>
          {goals.map((v, i) => (
            <div key={i} className="tripGoal">
              <div className="tripOrigin">
                <button
                  aria-pressed={i === target}
                  onClick={() => {
                    pick(i);
                    cell(null);
                  }}
                >
                  {labels[i]}
                </button>
                {chooser("目的地 " + labels[i], v.point, (p) => {
                  pick(i);
                  update(i, { point: p });
                })}
              </div>
              <div className="tripBar">
                <select
                  aria-label={labels[i] + "出發"}
                  value={v.time}
                  onChange={(e) => {
                    pick(i);
                    update(i, { time: +e.target.value });
                  }}
                >
                  {times.map((t, k) => (
                    <option key={k} value={k}>
                      {t}
                    </option>
                  ))}
                </select>
                {!dual && (
                  <label>
                    <input
                      type="checkbox"
                      checked={v.required}
                      onChange={(e) =>
                        update(i, { required: e.target.checked })
                      }
                    />{" "}
                    必要
                  </label>
                )}
              </div>
              <div className="tripBar">
                {(dual
                  ? (["limit"] as const)
                  : (["limit", "weekly"] as const)
                ).map((k, j) => (
                  <label key={k}>
                    {j ? "每週趟數" : "上限分鐘"}{" "}
                    <input
                      aria-label={labels[i] + (j ? "每週趟數" : "上限分鐘")}
                      type="number"
                      min={j ? 0 : 1}
                      max={j ? 70 : 360}
                      value={v[k]}
                      onChange={(e) =>
                        update(i, {
                          [k]: Math.max(
                            j ? 0 : 1,
                            Math.min(j ? 70 : 360, Math.round(+e.target.value)),
                          ),
                        })
                      }
                    />
                  </label>
                ))}
              </div>
            </div>
          ))}
          <div className="tripBar">
            {!dual && goals.length < 3 && (
              <button
                onClick={() => {
                  setGeneral([...goals, goal(goals.length)]);
                  share("");
                }}
              >
                ＋ 目的地
              </button>
            )}
            {!dual && goals.length > 1 && (
              <button
                onClick={() => {
                  reset();
                  setGeneral(goals.slice(0, -1));
                }}
              >
                移除末項
              </button>
            )}
          </div>
          <small>
            按起點字母及目的地名稱切換行程。
            {!dual && "每週趟數以單程計，0 趟略過該項。"}
          </small>
        </div>
        {filtering && !visibleRows.length && (
          <p className="tripView">
            目前沒有符合兩人時間上限的住所可在地圖顯示。
          </p>
        )}
        <div className="tripView" hidden={filtering && !visibleRows.length}>
          <div className="tripBar">
            {cuts.map((t) => (
              <button
                key={t}
                aria-pressed={limit === t}
                onClick={() => {
                  cut(t);
                  setBand(0);
                  cell(null);
                }}
              >
                {t} 分
              </button>
            ))}
            <b id="cellCount">{cells.length} 格</b>
          </div>
          {dual && (
            <p className="joint">
              雙人交集 · 綠框標示符合的候選住所{" "}
              {pairRanking.map((r) => letters[r.i]).join("、") || "無"}
              。下方色格僅為當前起點可達範圍。
            </p>
          )}
          <label>時間圖層<select value={band} onChange={e=>setBand(+e.target.value)}><option value={0}>上限內全部</option>{cuts.filter(t=>t<=limit).map(t=><option key={t} value={t}>{t===15?"15 分以內":(t-15)+" 分以上至 "+t+" 分（不含下界）"}</option>)}</select></label>
          <JourneyMap
            graph={g}
            origin={origin}
            dest={end}
            result={result}
            cells={cells}
            select={cell}
            highlights={dual ? highlights : undefined}
          />
          <div className="tripLegend">
            {cuts.map((t) => (
              <span key={t}>≤ {t} 分</span>
            ))}
          </div>
          <small>
            範圍為試辦路網的可達格心，空白含缺資料。深藍實線為步行，橘色虛線只連接上下車點。
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
            >
              © OpenStreetMap contributors · ODbL
            </a>
          </small>
          <details>
            <summary>可達格清單 · 依時間排序</summary>
            <div className="tripCells">
              {cells.map((c, i) => (
                <button key={i} onClick={() => cell(c)}>
                  格 {grid.indexOf(c) + 1} · {duration(c.seconds)}
                </button>
              ))}
            </div>
          </details>
          {clicked && <button onClick={() => cell(null)}>回到原目的地</button>}
          <details
            className="timeWindows"
            onToggle={(e) => toggleTimes(e.currentTarget.open)}
          >
            <summary>
              比較四個出發時段 · {origin.name} → {d.point.name}
            </summary>
            {windows.map((r, i) => (
              <p key={i}>
                {times[i]} ｜{" "}
                {typeof r === "string"
                  ? r
                  : duration(r.seconds) +
                    (r.estimated ? "（班距估算）" : "")}{" "}
                <button
                  disabled={i === d.time && !clicked}
                  onClick={() => update(target, { time: i })}
                >
                  套用{times[i]}
                </button>
              </p>
            ))}
          </details>
          <Journey
            result={result}
            from={origin.name}
            to={end.name}
            index={d.time}
          />
        </div>
      </div>
      <details>
        <summary>試算住房與通勤月支出</summary>
        <Costs
          key={JSON.stringify([origins, goals, mode])}
          names={origins.map((o) => o.name)}
          targets={goals.map((t) => t.point.name)}
          initial={matrix.map((row) => ({
            housing: "",
            fixed: "0",
            ticket: "0",
            rides: row.map((r, j) => ({
              frequency: String(goals[j].weekly),
              unit: "weekly",
              out: "",
              back: "",
              pass: false,
              seconds: typeof r === "string" ? "" : String(r.seconds),
              returnSeconds: "",
              uncertain: typeof r === "string" || r.estimated,
            })),
          }))}
        />
      </details>
      <section className="tripTable">
        <h2>{dual ? "雙人通勤候選排序" : "每週通勤比較"}</h2>
        {dual ? (
          <>
            <p>
              兩人皆在上限內才列入排序。
              {fair
                ? "先比較兩人時間差，再比較較久的一程與總時間。"
                : "先比較較久的一程，再比較兩人總時間。"}
              缺路網或班距估算列為待確認。
            </p>
            <label className="tripBar">
              <input
                type="checkbox"
                checked={qualifiedOnly}
                onChange={(e) => {
                  filterQualified(e.target.checked);
                  cell(null);
                }}
              />
              只看兩人都符合的住所
            </label>
            <label className="tripBar">
              <input
                type="checkbox"
                checked={fair}
                onChange={(e) => sortFair(e.target.checked)}
              />
              優先縮小兩人時間差
            </label>
            <details
              className="familyPlan"
              onToggle={(e) => setFamily(e.currentTarget.open)}
            >
              <summary>三人家庭選址 · 加入就學地點</summary>
              <p>
                沿用兩位工作者的去程設定。這裡獨立排名，先比較最長一程，再比較三人總時間。
              </p>
              <div className="tripBar">
                {chooser("就學地點", school.point, (p) =>
                  setSchool({ ...school, point: p }),
                )}
                <label>
                  上學出發
                  <select
                    value={school.time}
                    onChange={(e) =>
                      setSchool({ ...school, time: +e.target.value })
                    }
                  >
                    {times.map((s, i) => (
                      <option key={s} value={i}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  上學上限分鐘
                  <input
                    type="number"
                    min="1"
                    max="360"
                    value={school.limit}
                    onChange={(e) =>
                      setSchool({
                        ...school,
                        limit: Math.max(
                          1,
                          Math.min(360, Math.round(+e.target.value)),
                        ),
                      })
                    }
                  />
                </label>
              </div>
              <ol>
                {familyRows.map((r) => (
                  <li key={r.i}>
                    {letters[r.i]} · {origins[r.i].name} ｜ 最長{" "}
                    {duration(r.longest)} · 合計 {duration(r.total)}
                  </li>
                ))}
              </ol>
              {!familyRows.length && <p>沒有三人都符合的住所</p>}
              {schoolTrips.map((trip, i) => (
                <p key={i}>
                  {letters[i]} · 上學{" "}
                  {typeof trip === "string"
                    ? trip
                    : trip.estimated
                      ? "班距估算，待確認"
                      : duration(trip.seconds)}{" "}
                  ·{" "}
                  {familyRows.some((r) => r.i === i)
                    ? "三人符合"
                    : "未符合或資料不足"}
                </p>
              ))}
            </details>
            <details className="tripBudget">
              <summary>估算每月通勤時間與交通費</summary>
              <p>
                兩人可各填 0～31
                天。回程預設沿用去程，指定時段後依反向路線重算。票價假設雙向相同。先填共用票價，再按住所調整。個別欄位留空會沿用共用票價，兩者都未填則不計金額。
              </p>
              <div className="tripBar">
                {back.map((slot, i) => (
                  <label key={"return" + i}>
                    {labels[i]}回程時段
                    <select
                      value={slot}
                      onChange={(e) =>
                        setBack(
                          back.map((v, j) => (i === j ? +e.target.value : v)),
                        )
                      }
                    >
                      <option value={-1}>沿用去程</option>
                      {times.map((s, k) => (
                        <option key={k} value={k}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                <label>
                  其他每月固定支出
                  <input
                    inputMode="numeric"
                    value={fixed}
                    onChange={(e) => setFixed(e.target.value)}
                  />
                </label>
                <label>
                  每月儲蓄目標
                  <input
                    inputMode="numeric"
                    value={savings}
                    onChange={(e) => setSavings(e.target.value)}
                  />
                </label>
                {days.map((n, i) => (
                  <label key={i}>
                    {labels[i]}每月通勤天數
                    <input
                      type="number"
                      min="0"
                      max="31"
                      value={n}
                      onChange={(e) => {
                        const value = Math.min(
                          31,
                          Math.max(0, Math.round(+e.target.value)),
                        );
                        setDays(i ? [days[0], value] : [value, days[1]]);
                      }}
                    />
                  </label>
                ))}
                <label>
                  家庭月收入（元）
                  <input
                    inputMode="numeric"
                    value={income}
                    maxLength={8}
                    onChange={(e) => {
                      if (/^\d*$/.test(e.target.value))
                        setIncome(e.target.value);
                    }}
                  />
                </label>
                {fares.map((fare, j) => (
                  <label key={j}>
                    {labels[j]}單程費用（元）{" "}
                    <input
                      inputMode="numeric"
                      size={6}
                      maxLength={5}
                      value={fare}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (/^\d*$/.test(v))
                          setFares(fares.map((x, k) => (k === j ? v : x)));
                      }}
                    />
                  </label>
                ))}
              </div>
              <p>
                可用月租＝收入減固定支出、儲蓄及交通。首年支出含 12
                個月租金與交通、仲介及搬運，排除可退押金。金額請填 0～1,000
                萬元。
              </p>
              <p className="reportRanks">
                去程排名 ｜{" "}
                {pairRanking.map((r) => letters[r.i]).join(" → ") ||
                  "無符合住所"}{" "}
                · {fair ? "優先時間差" : "優先最長一程"}
              </p>
              <small>{notice}</small>
              {visibleRows.map((r) => {
                const keys = pair.map((g, i) =>
                  JSON.stringify([
                    mode,
                    key(origins[r.i]),
                    key(g.point),
                    i,
                    g.time,
                  ]),
                );
                const outgoing = monthlyTrip(
                  r.routes,
                  days,
                  fares.map((v, i) => overrides[keys[i]] || v),
                );
                const trips = returns[r.i];
                const round = trips.map((trip, i) => {
                  const out = seconds(r.routes[i]),
                    ret = seconds(trip ?? r.routes[i]);
                  return days[i] === 0
                    ? 0
                    : out === null || ret === null
                      ? null
                      : (out + ret) * days[i];
                });
                const hoursTotal = round.includes(null)
                  ? null
                  : round.reduce<number>((n, v) => n + (v ?? 0), 0) / 3600;
                const sum = hoursTotal === null ? null : outgoing;
                const home = key(origins[r.i]);
                const fields = expenses[home] ?? ["", "", "", ""];
                const plan = costs(
                  income,
                  fixed,
                  savings,
                  fields,
                  sum?.amount ?? null,
                );
                const bill = moving(fields[0], income, fields.slice(1));
                const cash = (n: number | null) =>
                  n === null ? "待補資料" : n.toLocaleString("zh-TW") + " 元";
                const totalCash =
                  sum && sum.amount !== null && bill.monthly !== null
                    ? bill.monthly + sum.amount
                    : null;
                return (
                  <div className="fareRow" key={r.i}>
                    <b>
                      {letters[r.i]} · {origins[r.i].name}
                    </b>
                    {sum && (
                      <div className="tripBar">
                        {keys.map((k, i) => (
                          <label key={k}>
                            {letters[r.i]} · {labels[i]}票價（元）{" "}
                            <input
                              inputMode="numeric"
                              size={6}
                              maxLength={5}
                              placeholder={fares[i] || "未填"}
                              value={overrides[k] ?? ""}
                              onChange={(e) => {
                                const v = e.target.value;
                                if (/^\d*$/.test(v))
                                  setOverrides((prev) => ({ ...prev, [k]: v }));
                              }}
                            />
                          </label>
                        ))}
                      </div>
                    )}
                    <details>
                      <summary>租屋負擔與搬家試算</summary>
                      <p>
                        首月現金含首月租金、可退押金、仲介與搬運。無支出請填
                        0，金額上限一千萬元。
                      </p>
                      <div className="tripBar">
                        {["月租", "押金", "仲介費", "搬運費"].map(
                          (label, j) => (
                            <label key={label}>
                              {letters[r.i]} · {label}（元）
                              <input
                                inputMode="numeric"
                                value={fields[j]}
                                maxLength={8}
                                onChange={(e) => {
                                  const value = e.target.value;
                                  if (/^\d*$/.test(value) && +value <= 10000000)
                                    setExpenses({
                                      ...expenses,
                                      [home]: fields.map((x, k) =>
                                        k === j ? value : x,
                                      ),
                                    });
                                }}
                              />
                            </label>
                          ),
                        )}
                      </div>
                    </details>
                    {pins.some((p) => p.id === origins[r.i].id) &&
                      !origins[r.i].private && (
                        <button
                          onClick={() =>
                            setNotice(
                              updateNote(origins[r.i].id, {
                                summary:
                                  new Date().toLocaleDateString("zh-TW") +
                                  " ｜ " +
                                  (hoursTotal === null
                                    ? "時間待確認"
                                    : hoursTotal.toFixed(1) + " 小時／月") +
                                  " · 月租加交通 " +
                                  cash(totalCash),
                              })
                                ? "已儲存本機試算摘要"
                                : "無法儲存",
                            )
                          }
                        >
                          儲存月費與通勤至收藏
                        </button>
                      )}
                    <article className="homeReport">
                      <h3>
                        {letters[r.i]} · {origins[r.i].name} ｜{" "}
                        {eligible.has(r.i)
                          ? "符合雙人上限"
                          : sum
                            ? "超出上限"
                            : "路線待確認"}
                      </h3>
                      {r.routes.map((route, i) => (
                        <p key={i}>
                          {labels[i]} → {pair[i].point.name} ·{" "}
                          {times[pair[i].time]} · {days[i]} 天 ｜{" "}
                          {typeof route === "string" || route.estimated
                            ? "待確認"
                            : duration(route.seconds)}{" "}
                          ／ 上限 {pair[i].limit} 分
                        </p>
                      ))}
                      {trips.map((trip, i) => (
                        <div key={i} className="backLeg">
                          {labels[i]}回程 ·{" "}
                          {trip === null
                            ? "沿用去程"
                            : times[back[i]] +
                              " ｜ " +
                              (typeof trip === "string"
                                ? trip
                                : trip.estimated
                                  ? "班距估算，待確認"
                                  : duration(trip.seconds))}
                          {trip !== null && (
                            <details>
                              <summary>回程路線 · {labels[i]}</summary>
                              <Journey
                                from={pair[i].point.name}
                                to={origins[r.i].name}
                                index={back[i]}
                                result={trip}
                              />
                            </details>
                          )}
                        </div>
                      ))}
                      <span>
                        {sum
                          ? `每月合計 ${hoursTotal === null ? "時間待確認" : hoursTotal.toFixed(1) + " 小時"} · ${sum.amount === null ? "請填兩人票價" : sum.amount.toLocaleString("zh-TW") + " 元"}`
                          : "路線待確認，暫不估算"}
                      </span>
                      <p>
                        租金負擔率{" "}
                        {bill.ratio === null
                          ? "待補租金與正收入"
                          : bill.ratio.toFixed(1) + "%"}{" "}
                        · 入住現金 {cash(bill.initial)} · 月租加交通{" "}
                        {cash(totalCash)}
                      </p>
                      <p>
                        可用月租{" "}
                        {plan.cap !== null && plan.cap < 0
                          ? "不足 " + cash(-plan.cap)
                          : cash(plan.cap)}{" "}
                        · 首年支出 {cash(plan.annual)}
                      </p>
                      {totalCash !== null && totalCash > 0 && (
                        <div className="costStrip" aria-label="月租與交通占比">
                          <span
                            style={{
                              width:
                                (100 * Number(fields[0])) / totalCash + "%",
                            }}
                          />
                        </div>
                      )}
                      <small>
                        月租 {cash(bill.monthly)} · 交通{" "}
                        {cash(sum?.amount ?? null)}
                      </small>
                    </article>
                  </div>
                );
              })}
              <p>
                選址報告包含目前顯示的住所、目的地及試算金額。列印前請確認隱私與回程時段。
              </p>
              <button
                disabled={!visibleRows.length}
                onClick={() => {
                  document.body.classList.add("printHomes");
                  try {
                    window.print();
                  } finally {
                    document.body.classList.remove("printHomes");
                  }
                }}
              >
                列印選址報告／另存 PDF
              </button>
            </details>
            <details className="sensitivity">
              <summary>兩人上限各放寬 10 分鐘會怎樣？</summary>
              <p>
                目前排序{" "}
                {pairRanking.map((r) => letters[r.i]).join(" → ") || "無"} ｜
                放寬後 {relaxed.map((r) => letters[r.i]).join(" → ") || "無"}
                （最高 360 分）
              </p>
            </details>
            <small>兩人共用時間刻度，直線標示各自的上限。</small>
            <p role="status">
              顯示 {visibleRows.length}／{rows.length} 個住所
            </p>
            {pairRanking.length ? (
              <ol>
                {pairRanking.map((r, i) => (
                  <li key={r.i}>
                    {(!fair || r.gap === pairRanking[i - 1]?.gap) &&
                    r.slowest === pairRanking[i - 1]?.slowest &&
                    r.total === pairRanking[i - 1]?.total
                      ? "同分 · "
                      : ""}
                    {letters[r.i]} {origins[r.i].name} · 較久一程{" "}
                    {duration(r.slowest)} · 合計 {duration(r.total)}
                    {fair && " · 相差 " + duration(r.gap)}
                  </li>
                ))}
              </ol>
            ) : (
              <div className="limitHint">
                <p>
                  目前沒有兩人都符合的候選住所。
                  {filtering
                    ? "關閉篩選可查看各路線原因。"
                    : "請查看下方各路線結果。"}
                </p>
                {suggestion ? (
                  <>
                    <p>
                      合計最少放寬 {suggestion.extra} 分鐘可納入{" "}
                      {letters[suggestion.i]} · {origins[suggestion.i].name}
                      。第一人上限 {suggestion.limits[0]} 分鐘，第二人上限{" "}
                      {suggestion.limits[1]} 分鐘。
                    </p>
                    <button
                      onClick={() => {
                        setPair([
                          { ...pair[0], limit: suggestion.limits[0] },
                          { ...pair[1], limit: suggestion.limits[1] },
                        ]);
                        choose(suggestion.i);
                        cell(null);
                        share("");
                      }}
                    >
                      套用建議上限
                    </button>
                  </>
                ) : (
                  <small>缺少可核實的路線或超出 360 分鐘，無法建議。</small>
                )}
              </div>
            )}
          </>
        ) : (
          <>
            <p>
              可共同比較 {covered} / {total} 趟。
              {goals
                .filter((_, i) => !common[i])
                .map((v) => v.point.name)
                .join("、")}
              {common.some((c) => !c) && " 未列入共同時間。"}
            </p>
            {ranking.length ? (
              <ol>
                {ranking.map((r, i) => (
                  <li key={r.i}>
                    {r.seconds === ranking[i - 1]?.seconds ? "同分 · " : ""}
                    {letters[r.i]} {origins[r.i].name} · {duration(r.seconds)}
                    ／週
                  </li>
                ))}
              </ol>
            ) : (
              <p>至少需要兩個符合必要條件的起點及共同有效趟數，暫停排名。</p>
            )}
          </>
        )}
        {visibleRows.map((r) => (
          <div
            key={r.i}
            className={dual ? "tripRow commuteCandidate" : "tripRow"}
          >
            <b>
              {letters[r.i]} · {origins[r.i].name}　{r.status}
            </b>
            {r.routes.map((x, i) => (
              <button
                key={i}
                aria-pressed={
                  dual ? active === r.i && target === i && !clicked : undefined
                }
                onClick={() => {
                  choose(r.i);
                  pick(i);
                  cell(null);
                }}
              >
                {labels[i]} ·{" "}
                {typeof x === "string" ? "" : duration(x.seconds) + " · "}
                {goals[i].weekly ? r.reasons[i] : "略過"}
                {dual && <Margin seconds={timeMargin(x, goals[i].limit)} />}
                {dual && typeof x !== "string" && (
                  <span className="commuteBar" aria-hidden="true">
                    <i
                      style={{
                        left:
                          Math.min(99, (100 * goals[i].limit * 60) / longest) +
                          "%",
                      }}
                    />
                    <span
                      className={x.estimated ? "estimated" : ""}
                      style={{ width: (100 * x.seconds) / longest + "%" }}
                    />
                  </span>
                )}
              </button>
            ))}
            {dual && <small>{pairGap(r.routes)}</small>}
          </div>
        ))}
        <div className="tripBar">
          <button onClick={publish}>分享公開車站</button>
          <button
            disabled={
              !origins.some(publicStop) ||
              !goals.some((v) => publicStop(v.point))
            }
            onClick={csv}
          >
            公開行程 CSV
          </button>
        </div>
        {link && <output>{link}</output>}
        <small>
          只分享公開試辦車站、出發時窗、運具及版本。私人位置、用途、趟數、限制與排名不匯出。重開後套用預設條件。
        </small>
      </section>
      <Corridor walk={g.version} />
      <details>
        <summary>涵蓋範圍、來源與限制</summary>
        <p>
          臺北大眾捷運股份有限公司（政府資料開放授權條款第 1 版）、
          <a
            href="https://ebus.gov.taipei/Route/StopsOfRoute?routeid=0100002200"
            target="_blank"
            rel="noreferrer"
          >
            大臺北公車 22 路
          </a>
          。捷運採發車時刻及站內步行假設。公車依班距中點與模型車速推算，估算結果不列入精確比較。步行每秒
          1.2 公尺，未計號誌、坡度或臨時施工。最多步行 1,200
          公尺至首站，另比較直接步行。只在選定入口及班表內尋找較快方案。私人位置若無法接入，請改選已驗證入口。
        </p>
        <p>
          路網{" "}
          <time dateTime={g.version}>
            {new Date(g.version).toLocaleString("zh-TW", {
              timeZone: "Asia/Taipei",
              hour12: false,
            })}
          </time>{" "}
          · 班表 {version} · 歷史服務日 {dates.join(" / ")} · 臺灣時間
        </p>
      </details>
    </section>
  );
}
function pairGap([a, b]: (Result | string)[]) {
  if (
    typeof a === "string" ||
    typeof b === "string" ||
    a.estimated ||
    b.estimated
  )
    return "時間差待確認";
  if (a.seconds === b.seconds) return "兩人單程時間相同";
  return (
    (a.seconds > b.seconds ? "第一人" : "第二人") +
    "多花 " +
    duration(Math.abs(a.seconds - b.seconds))
  );
}

function Journey({
  result: r,
  from,
  to,
  index,
}: {
  result: Result | string;
  from: string;
  to: string;
  index: number;
}) {
  let at = hours[index] * 3600;
  return (
    <section className="tripDetail">
      <h2>
        {from} → {to}
      </h2>
      {typeof r === "string" ? (
        <p role="status">{r}。請改選試辦車站。</p>
      ) : (
        <>
          <strong>{duration(r.seconds)}</strong>　{dates[index === 3 ? 1 : 0]} ·{" "}
          {time(at)} → {time(at + r.seconds)}
          <p>
            {r.estimated
              ? "22 路班距與車程估算 · 不列入精確排名"
              : r.legs.some((l) => l.kind === "ride")
                ? "歷史班表 · 站內步行為估時"
                : "直接步行 · 每秒 1.2 公尺"}
          </p>
          <ol>
            {r.legs.map((l, i) => {
              const start = at;
              at += l.seconds;
              return (
                <li key={i}>
                  <b>
                    {time(start)}
                    {"　"}
                    {
                      { walk: "步行", ride: "乘車", wait: "候車" }[l.kind]
                    } · {duration(l.seconds)}
                  </b>
                  <br />
                  {l.from}
                  {l.to !== l.from ? " → " + l.to : ""}　{l.line}
                </li>
              );
            })}
          </ol>
          {r.paths.map((v, i) => (
            <details key={i}>
              <summary>
                步行 {Math.round(v.meters)} m · 橋梁路段 {v.bridges.length} ·
                階梯路段 {v.steps.length}
              </summary>
              OSM 路段編號 {v.ways.join(" → ")}
            </details>
          ))}
        </>
      )}
    </section>
  );
}
