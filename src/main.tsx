import { Visits, Nearby } from "./Viewings.tsx";
import { Backup } from "./Board.tsx";
import { Rentals } from "./Rentals.tsx";
import { Shortlist, useShortlist, Radar, Strengths } from "./Shortlist.tsx";
import { ScoreLab } from "./ScoreLab.tsx";
import { PublicPrint, savePng } from "./ScoreReport.tsx";
import { Areas } from "./Areas.tsx";
import { circle } from "./twin.ts";
import { loadSnapshot, type Snapshot } from "./snapshot.ts";
import { parseShare, placeFinder, type Share } from "./share.ts";
import { lazySearch } from "./search.ts";
import { useShareSession } from "./useShareSession.ts";
import { Deferred, routeComponent } from "./Deferred.tsx";
import { useMemo, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  MapPinned,
  Building2,
  Compass,
  TrendingUp,
  Columns2,
  List,
  Map as MapIcon,
  ChartNoAxesColumn,
  Database,
  Search,
  Plus,
  TrainFront,
  Bike,
  Trees,
  Utensils,
  ArrowRight,
  ArrowLeft,
  SlidersHorizontal,
  X,
  Download,
  Link2,
  MapPin,
  ChevronDown,
} from "lucide-react";
import {
  prepare,
  ranking,
  compare,
  priceScore,
  conditions,
  tied,
  labels,
  presets,
  project,
  district,
  retainedText,
} from "./model.ts";
import type { Place, XY, Data, Details, Score } from "./model.ts";
import { palette } from "./palette.ts";
import { rememberScroll } from "./navigation.ts";
import { stamp } from "./stamp.ts";
import "./style.css";
import "./atlas.css";
import { labelTheme } from "./theme";

const root = createRoot(document.getElementById("root")!);
const letter = (i: number) => String.fromCharCode(65 + i);
const tabs = [
  "探索地圖",
  "地點比較",
  "區域探索",
  "資料與方法",
  "通勤",
  "居住",
  "選址",
  "趨勢",
];
const routes = [
  "/",
  "/compare",
  "/areas",
  "/data",
  "/commute",
  "/living",
  "/recommend",
  "/trends",
];
const siteTitle = document.title;
const symbols = [TrainFront, Bike, Trees, Utensils];
const scoreText = (x: Score) => (x === null ? "—" : x.toFixed(1));
const route = () =>
  Math.max(0, routes.indexOf(location.hash.slice(1).split("?")[0]));
const MapPanel = routeComponent(
  () => import("./Map.tsx"),
  route() === 0,
  // Keeps the panel below from jumping when the map arrives.
  <section id="map-panel" className="mapwrap" aria-label="生活圈地圖">
    <p role="status">正在載入地圖…</p>
  </section>,
);
const Recommend = routeComponent(
  () => import("./Recommend.tsx"),
  route() === 6,
);
const Trends = routeComponent(() => import("./Trends.tsx"), route() === 7);
const Living = routeComponent(() => import("./Living.tsx"), route() === 5);
const Commute = routeComponent(() => import("./Commute.tsx"), route() === 4);
const Report = routeComponent(() => import("./Report.tsx"), route() === 3);
// The address after # names a page, so a normal skip link would leave it.
const skip = () => {
  const main = document.querySelector<HTMLElement>("main, [role=main]");
  if (!main) return;
  main.tabIndex = -1;
  main.focus();
};
const go = (i: number) => {
  location.hash = routes[i];
};
const raw = (d: Details) => [
  ...d.stations.map((s) =>
    s.partial
      ? "涵蓋不足"
      : s.nearest
        ? Math.round(s.d) + " m"
        : "超過 " + s.max + " m",
  ),
  d.foodStatus === "loading"
    ? "載入中"
    : d.foodStatus === "failed"
      ? "載入失敗"
      : d.values[3] === null
        ? "涵蓋不足"
        : "約 " + d.estimate + " 處",
];
function createWorld({ data, pending }: Snapshot, previous?: World | null) {
  const spatial = prepare(data, fetch, previous?.spatial.tiles);
  const { points, inspect } = spatial;
  const revision = data.revision ?? data.checked;
  const index = placeFinder(points);
  function readShare() {
    return parseShare(location.hash, index, revision, data.model);
  }
  const { find: findPlaces, warm } = lazySearch(points, (p) =>
    district(data, p.xy),
  );
  const suggested = ["大安森林公園", "中山站出口1"]
    .map((s) => points.find((p) => p.name === s)!)
    .filter(Boolean);
  const examples = suggested.length === 2 ? suggested : points.slice(0, 2);
  const daily = data.sources?.bike?.fetched ?? data.checked;
  const parkDate = data.sources?.parks?.fetched ?? data.checked;
  const date = daily.slice(0, 10);
  const dormant = Date.now() - Date.parse(daily) > 2 * 86400000;
  const overdue = Date.now() - Date.parse(parkDate) >= 7 * 86400000;
  return {
    data,
    pending,
    spatial,
    points,
    inspect,
    revision,
    index,
    readShare,
    findPlaces,
    warm,
    examples,
    daily,
    parkDate,
    date,
    dormant,
    overdue,
  };
}
type World = {
  data: Data;
  pending: boolean;
  spatial: ReturnType<typeof prepare>;
  points: Place[];
  inspect: ReturnType<typeof prepare>["inspect"];
  revision: string;
  index: ReturnType<typeof placeFinder>;
  readShare: () => Share | null;
  findPlaces: ReturnType<typeof lazySearch>["find"];
  warm: ReturnType<typeof lazySearch>["warm"];
  examples: Place[];
  daily: string;
  parkDate: string;
  date: string;
  dormant: boolean;
  overdue: boolean;
};
function Header({
  page,
  count,
  world,
}: {
  page: number;
  count?: number;
  world?: World;
}) {
  useEffect(labelTheme, []);
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    // The bar scrolls sideways on phones. Bring the open page into view.
    const nav = bar.current!,
      here = nav.querySelector<HTMLElement>(".here");
    if (here)
      nav.scrollLeft =
        here.offsetLeft -
        nav.offsetLeft -
        (nav.clientWidth - here.offsetWidth) / 2;
  }, [page]);
  return (
    <header>
      <button className="skip" type="button" onClick={skip}>
        跳到主要內容
      </button>
      <a className="logo" href="#/">
        <MapPinned />
        CityScope
      </a>
      <nav aria-label="主要導覽" ref={bar}>
        {tabs.map((title, i) => {
          const Icon = [
            MapIcon,
            ChartNoAxesColumn,
            MapPin,
            Database,
            TrainFront,
            Building2,
            Compass,
            TrendingUp,
          ][i];
          return (
            <a
              href={"#" + routes[i]}
              aria-current={page === i ? "page" : undefined}
              key={title}
              className={page === i ? "here" : ""}
            >
              <Icon />
              {title}
              {i === 1 && count !== undefined && <em>{count}</em>}
            </a>
          );
        })}
      </nav>
      <a href="#/data" className="date">
        {world &&
          (world.data.extension ? "雙北" : "臺北市") +
            "　·　臺北 " +
            world.date +
            (world.dormant
              ? "（待更新）"
              : world.overdue
                ? "（公園待更新）"
                : "")}
      </a>
      <button id="theme" type="button">
        深色
      </button>
    </header>
  );
}
function Skeleton() {
  return (
    <main className="skeleton">
      <p role="status">正在載入地點與生活圈資料…</p>
      <i />
      <i />
      <i />
    </main>
  );
}
function Session({ world }: { world: World }) {
  const session = useShareSession(world.readShare);
  return <App key={session.key} shared={session.share} world={world} />;
}
function Root() {
  const [hash, setHash] = useState(location.hash);
  const page = route();
  const [world, setWorld] = useState<World | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [trendsDone, finishTrends] = useState(false);
  useEffect(() => {
    document.title = page ? tabs[page] + "｜CityScope" : siteTitle;
  }, [page]);
  useEffect(() => {
    const change = () => setHash(location.hash);
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  // Trends has its own files. Let them finish before downloading the map data.
  const wanted = page !== 7 || trendsDone;
  const started = useRef(-1);
  useEffect(() => {
    if (!wanted || started.current === attempt) return;
    started.current = attempt;
    let latest: World | null = null;
    loadSnapshot((snapshot) => {
      latest = createWorld(snapshot, latest);
      setWorld(latest);
    }).catch(() => {
      if (!latest) setFailed(true);
    });
  }, [wanted, attempt]);
  // Get the search ready while nothing else is happening, a few places at a time.
  useEffect(() => {
    if (!world || world.pending) return;
    let timer = 0;
    const step = () => {
      const end = performance.now() + 8;
      if (!world.warm(() => performance.now() < end))
        timer = window.setTimeout(step, 30);
    };
    timer = window.setTimeout(step, 600);
    return () => clearTimeout(timer);
  }, [world]);
  // A shared link can point at either city, so it is read once both are known.
  const ready = world && !(world.pending && hash.startsWith("#/compare?"));
  return (
    <>
      {ready ? (
        <Session world={world} />
      ) : (
        <>
          <Header page={page} />
          {page !== 7 &&
            (failed ? (
              <main role="alert">
                <h1>無法載入臺北市資料。</h1>
                <p>請確認網路連線後重試。已存在本機的收藏會保留。</p>
                <button
                  onClick={() => {
                    setFailed(false);
                    setAttempt((previous) => previous + 1);
                  }}
                >
                  重試
                </button>
              </main>
            ) : (
              <Skeleton />
            ))}
        </>
      )}
      {page === 7 && (
        <main>
          <Back />
          <h1>全臺趨勢</h1>
          <Deferred name="趨勢">
            <Trends onSettled={() => finishTrends(true)} />
          </Deferred>
        </main>
      )}
    </>
  );
}
const Back = () => (
  <a href="#/" className="back">
    <ArrowLeft />
    返回地圖
  </a>
);
function App({ shared, world }: { shared: Share | null; world: World }) {
  const {
    data,
    spatial,
    points,
    inspect,
    revision,
    index,
    findPlaces,
    examples,
    daily,
    parkDate,
    date,
    dormant,
    overdue,
  } = world;
  const savedHomes = useShortlist(index);
  const start = shared ? shared.points : examples;
  const [review, setReview] = useState(
    Boolean(
      shared &&
      (shared.missing ||
        shared.over ||
        shared.duplicates ||
        shared.outdated ||
        shared.invalidWeights ||
        shared.points.length < 2),
    ),
  );

  const [personal, setPersonal] = useState(false);
  const [collapsed, collapse] = useState(false);
  const [view, setView] = useState("split");
  const [sheet, setSheet] = useState<"mini" | "half" | "full">("half");
  const [panelHeight,resizePanel]=useState(58)
  const swipe = useRef<number | null>(null);
  const handle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const button = handle.current;
    if (!button?.offsetHeight || view !== "split") return;
    button.parentElement?.scrollTo(0, 0);
    if (sheet === "full") button.scrollIntoView({ block: "start" });
    else window.scrollTo(0, 0);
  }, [sheet, view]);
  const dialog = useRef<HTMLDialogElement>(null);
  const [page, setPage] = useState(route);
  const [selected, setList] = useState<Details[]>(() => start.map(inspect));
  const [epoch, refresh] = useState(0);
  const [retry, setRetry] = useState(0);
  const places = useMemo(() => selected.map((x) => x.p), [selected]);
  const list = useMemo(() => places.map(inspect), [places, epoch, inspect]);
  const [active, setActive] = useState(0);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const [searching, search] = useState(false);
  const [prefs, setPrefs] = useState(shared?.prefs ?? presets.均衡);
  const [mode, setMode] = useState("僅比較周邊");
  const [money, setMoney] = useState<Record<string, number>>({});
  const [budget, setBudget] = useState(20000);
  const [strict, setStrict] = useState(false);
  const [limit, setLimit] = useState(0);
  const [message, setMessage] = useState(
    shared && !review ? "已載入公開地標，未含私人價格。" : "",
  );
  const [replace, setReplace] = useState<Place | null>(null);
  useEffect(() => {
    if (!replace) return;
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, [replace]);
  const [pickArea, setArea] = useState("大安區");
  const [radius, setRadius] = useState(500);
  useEffect(() => {
    const { tiles } = spatial;
    if (!tiles || page > 1) return;
    let current = true;
    const keys = places.some((p) => p.kind === "pin")
      ? tiles.all
      : places.flatMap((p, i) =>
          tiles.ids(
            p.xy,
            36 + (page === 0 && active === i ? Math.max(radius, 500) : 500),
          ),
        );
    void tiles.load(keys).then(() => {
      if (current) refresh((n) => n + 1);
    });
    return () => {
      current = false;
    };
  }, [places, page, active, radius, retry, spatial]);
  useEffect(() => {
    const change = () => {
      setPage(route());
      setView("split");
      setSheet("half");
      setReplace(null);
      search(false);
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  const d = list[active],
    priced = mode !== "僅比較周邊";
  const local = useMemo(
    () => (d ? circle(spatial, d.p, radius) : null),
    [d, radius, spatial],
  );
  const housing =
    (d?.isNew ? data.extension?.housing : undefined) ?? data.housing;
  const effective = prefs.map((w, i) => (i || priced ? w : 0));
  const scores = list.map((l) => [
    priceScore(money[l.p.id], budget),
    ...l.values,
  ]);
  const flags = list.map((l) =>
    conditions(l.stations[0], limit, money[l.p.id], budget, strict, priced),
  );
  const included = list.map((_, i) => i).filter((i) => !flags[i]);
  const eligible = included.map((i) => scores[i]);
  const comparison = compare(eligible, effective);
  const pending = list.some((l) => l.foodStatus === "loading");
  const ranked = !pending && comparison.valid && included.length > 1;
  const order = ranking(comparison);
  function previewOrder(multiplier: number, weights: number[]) {
    const cap = budget * multiplier;
    const ids = list.flatMap((l, i) =>
      conditions(l.stations[0], limit, money[l.p.id], cap, strict, priced)
        ? []
        : [i],
    );
    const result = compare(
      ids.map((i) => [priceScore(money[list[i].p.id], cap), ...list[i].values]),
      weights,
    );
    const sorted = ranking(result);
    return (
      sorted
        .map(
          ({ i, gap }, k) =>
            (k ? (tied(gap - sorted[k - 1].gap) ? " ＝ " : " → ") : "") +
            letter(ids[i]),
        )
        .join("") || "資料不足"
    );
  }
  function favorite(op: "save" | "load" | "clear") {
    const key = "cityscope-v1";
    try {
      if (op === "clear") {
        localStorage.removeItem(key);
        savedHomes.save([],true);
        location.replace(location.pathname + "#/");
        location.reload();
        return;
      }
      if (op === "save") {
        const ids = list.filter((l) => l.p.kind !== "pin").map((l) => l.p.id);
        if (!ids.length) {
          setMessage("請先加入公開地標");
          return;
        }
        localStorage.setItem(
          key,
          JSON.stringify({ ids, prefs, checked: revision }),
        );
        setMessage("已儲存在此裝置，僅含公開地標與偏好。");
        return;
      }
      const saved = JSON.parse(localStorage.getItem(key) || "null");
      if (!saved) {
        setMessage("此裝置尚無收藏");
        return;
      }
      if (saved.checked !== revision && !confirm("快照已更新，要重新計算嗎？"))
        return;
      const known: Place[] = saved.ids.flatMap(
        (id: string) => index.get(id) ?? [],
      );
      const hits = [...new Set(known)].slice(0, 4);
      if (
        !hits.length ||
        saved.prefs.length !== 5 ||
        !saved.prefs.every(
          (n: number) => Number.isFinite(n) && n >= 0 && n <= 100,
        )
      )
        throw Error();
      if (
        hits.length !== saved.ids.length &&
        !confirm(
          "收藏中有地標已失效，僅載入可用的 " + hits.length + " 個地點？",
        )
      )
        return;
      setActive(0);
      setList(hits.map(inspect));
      setPrefs(saved.prefs);
      setMoney({});
      setBudget(20000);
      setMode("僅比較周邊");
      setStrict(false);
      setLimit(0);
      setPersonal(false);
      setMessage("已載入 " + hits.length + " 個公開地標，未含私人價格。");
    } catch {
      setMessage("無法存取收藏，請檢查瀏覽器設定或清除舊收藏。");
    }
  }
  const bounds = included.map((idx, j) => {
    const detail = list[idx];
    const total = comparison.totals[j] ?? 0;
    const base = total - comparison.contributions[j][4];
    return [detail.low, detail.high].map(
      (n) => base + comparison.normalized[4] * Math.min(100, n * 5),
    );
  });
  const overlap = bounds.some(([lo, hi], i) =>
    bounds.some(
      ([low, high], j) =>
        j > i && lo <= high && low <= hi && (hi > lo || high > low),
    ),
  );
  const { items: results, approximate } = useMemo(
    () => findPlaces(query),
    [query, findPlaces],
  );
  function select(p: Place) {
    const known = list.findIndex((l) => l.p.id === p.id);
    if (known >= 0) setActive(known);
    else {
      if (!district(data, p.xy)) {
        setMessage(
          world.pending
            ? "新北資料還在載入，請稍候再選這個位置。"
            : "這個位置超出資料涵蓋範圍，請重新選點。",
        );
        return;
      }
      if (list.length === 4) {
        setReplace(p);
        search(false);
        return;
      }
      setList([...list, inspect(p)]);
      setActive(list.length);
    }
    search(false);
    setCursor(0);
    setSheet("half");
    setQuery("");
    go(0);
  }
  function remove(i: number) {
    setList(list.filter((_, j) => j !== i));
    setActive(0);
    setMoney((previous) => {
      const next = { ...previous };
      delete next[list[i].p.id];
      return next;
    });
  }
  function custom(ll: XY) {
    const xy = project(ll);
    select({
      id: "custom" + ll.join(","),
      xy,
      ll,
      kind: "pin",
      name: (district(data, xy) ?? "") + "自訂位置",
    });
  }
  function share() {
    const url = new URL(location.href);
    const s = new URLSearchParams();
    const safe = list.filter((l) => l.p.kind !== "pin");
    if (safe.length < 2) {
      setMessage("分享至少需要兩個公開地標。自訂位置與金額只留在本機。");
      return;
    }
    safe.forEach((l) => s.append("p", l.p.id));
    s.set("w", [0, ...prefs.slice(1)].join(","));
    url.search = "";
    s.set("v", revision);
    s.set("model", data.model);
    s.set("mode", "nearby");
    url.hash = "/compare?" + s;
    if (
      window.confirm(
        "僅分享公開地標和權重。將略過自訂位置、價格與硬條件，並重新計算周邊分數。",
      )
    ) {
      if (!navigator.clipboard) {
        window.prompt("複製分享連結", url.href);
        return;
      }
      navigator.clipboard
        .writeText(url.href)
        .then(() => setMessage("已複製比較連結。"))
        .catch(() => window.prompt("複製分享連結", url.href));
    }
  }
  function report(personal = false) {
    const csv = [
      [
        "地點",
        "行政區",
        ...labels.slice(1),
        "周邊分數",
        "共同覆蓋率",
        ...labels.slice(1).map((l) => l + "貢獻"),
        "資料批次日期",
        "公園日期",
        "快照識別碼",
        "模型",
        "周邊權重",
        "未計分原因",
        "餐飲下界",
        "餐飲上界",
        ...(personal ? [mode, "預算", "本次總分", "條件排除"] : []),
      ],
    ];
    const result = compare(
      list.map((l) => [null, ...l.values]),
      [0, ...prefs.slice(1)],
    );
    list.forEach((l, i) =>
      csv.push([
        l.p.kind === "pin" ? "私人位置 " + letter(i) : l.p.name,
        l.area || "",
        ...raw(l),
        scoreText(result.totals[i]),
        Number((result.coverage * 100).toFixed(3)) + "%",
        ...result.contributions[i]
          .slice(1)
          .map((n, k) =>
            result.valid && result.normalized[k + 1] ? n.toFixed(2) : "—",
          ),
        date,
        parkDate.slice(0, 10),
        revision,
        data.model,
        prefs.slice(1).join("/"),
        result.valid ? "" : "共同覆蓋或權重不足",
        l.values[3] === null ? "" : String(l.low),
        l.values[3] === null ? "" : String(l.high),
        ...(personal
          ? [
              String(money[l.p.id] ?? ""),
              String(budget),
              scoreText(comparison.totals[included.indexOf(i)] ?? null),
              flags[i],
            ]
          : []),
      ]),
    );
    return csv;
  }
  function exportCsv() {
    const text = report(personal)
      .map((r) =>
        r
          .map(
            (x) =>
              '"' + x.replace(/^[=+@-]/, "'$&").replaceAll('"', '""') + '"',
          )
          .join(","),
      )
      .join("\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["\ufeff" + text]));
    link.download = "CityScope-" + date + ".csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  }
  const picker = (
    <div
      className="picker"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) search(false);
      }}
    >
      <Search />
      <input
        aria-label="搜尋地點"
        aria-expanded={searching}
        aria-controls={searching ? "search-results" : undefined}
        role="combobox"
        aria-haspopup="listbox"
        aria-autocomplete="list"
        aria-activedescendant={
          searching && results[cursor] ? "result-" + cursor : undefined
        }
        placeholder="搜尋捷運站、公園、行政區…"
        value={query}
        onFocus={() => {
          search(true);
          if (view === "split") setSheet("full");
        }}
        onClick={() => search(true)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Escape") search(false);
          if (
            (e.key === "ArrowDown" || e.key === "ArrowUp") &&
            results.length
          ) {
            e.preventDefault();
            search(true);
            const index =
              (cursor + (e.key === "ArrowDown" ? 1 : -1) + results.length) %
              results.length;
            setCursor(index);
            requestAnimationFrame(() =>
              document
                .getElementById("result-" + index)
                ?.scrollIntoView({ block: "nearest" }),
            );
          }
          if (searching && e.key === "Enter" && results[cursor])
            select(results[cursor]);
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          setCursor(0);
          search(true);
        }}
      />
      {searching && (
        <>
          <button aria-label="關閉搜尋" onClick={() => search(false)}>
            <X />
          </button>
          <div
            className="results"
            id="search-results"
            role="listbox"
            aria-label="搜尋結果"
          >
            {!results.length && <p>沒有符合的地標，可改用地圖落點。</p>}
            {approximate && (
              <p role="status">找不到完全符合的地點，請確認以下近似地標。</p>
            )}
            {results.map((p, i) => (
              <button
                key={p.id}
                id={"result-" + i}
                role="option"
                aria-selected={cursor === i}
                tabIndex={-1}
                onClick={() => select(p)}
              >
                <MapPin />
                <span>
                  {p.name} <small>{district(data, p.xy)}</small>
                </span>
                <Plus />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
  const switcher = (
    <div className="switcher">
      {list.map((l, i) => (
        <div key={l.p.id} className={active === i ? "chosen" : ""}>
          <button aria-pressed={active === i} onClick={() => setActive(i)}>
            <b style={{ background: palette[i] }}>{letter(i)}</b>
            {l.p.name}
          </button>
          {list.length > 1 && (
            <button aria-label={"移除" + l.p.name} onClick={() => remove(i)}>
              <X />
            </button>
          )}
        </div>
      ))}
    </div>
  );
  if (review && shared)
    return (
      <main className="review">
        <h1>確認分享地標</h1>
        <section className="card">
          <h2>
            {shared.points.length ? "部分設定需要確認" : "找不到分享地標"}
          </h2>
          <p>
            收到 {shared.requested} 個地點，能載入 {shared.points.length}{" "}
            個，失效 {shared.missing} 個。
          </p>
          {!!shared.duplicates && <p>略過 {shared.duplicates} 個重複地點。</p>}
          {!!shared.moved && (
            <p>來源更新了 {shared.moved} 個地點的座標，改用目前位置。</p>
          )}
          {!!shared.over && (
            <p>最多可比較四地，另有 {shared.over} 個地點不會載入。</p>
          )}
          {shared.outdated && (
            <p>快照或評分版本不同。繼續時會使用 {date} 的資料重新計算。</p>
          )}
          {shared.invalidWeights && <p>權重格式有誤。繼續時會套用均衡偏好。</p>}
          <ol>
            {shared.points.map((p) => (
              <li key={p.id}>{p.name}</li>
            ))}
          </ol>
          {shared.points.length === 1 && <p>請再選至少一個地點才可比較。</p>}
          <div className="actions">
            {shared.points.length > 0 && (
              <button
                className="blue"
                onClick={() => {
                  setReview(false);
                  setMessage("已載入可用公開地標，未含私人價格。");
                }}
              >
                載入可用地標
              </button>
            )}
            <button
              onClick={() => {
                setList([]);
                setReview(false);
                setQuery("");
                search(true);
                history.replaceState(history.state, "", "#/compare");
              }}
            >
              重新搜尋
            </button>
            <button
              onClick={() => {
                setList(examples.map(inspect));
                setPrefs(presets.均衡);
                setReview(false);
                history.replaceState(history.state, "", "#/");
                setPage(0);
              }}
            >
              開啟示範地點
            </button>
          </div>
        </section>
      </main>
    );
  if (!list.length && page !== 7)
    return (
      <main className="review">
        <h1>搜尋第一個地點</h1>
        {picker}
        <div className="actions">
          <button
            onClick={() => {
              setList(examples.map(inspect));
              go(0);
            }}
          >
            開啟示範地點
          </button>
        </div>
      </main>
    );
  return (
    <>
      <Header page={page} count={list.length} world={world} />
      {page < 2 &&
        (list.some((l) => l.foodStatus === "failed") ||
          (page === 0 &&
            d &&
            !d.isNew &&
            d.edge >= radius + 4 &&
            local?.foodStatus === "failed")) && (
          <button className="message" onClick={() => setRetry((n) => n + 1)}>
            餐飲分區載入失敗，統計未完成。重試
          </button>
        )}
      {message && (
        <button className="message" onClick={() => setMessage("")}>
          {message}
          <X />
        </button>
      )}
      {replace && (
        <dialog
          className="shade"
          ref={dialog}
          aria-labelledby="replace-title"
          onCancel={() => setReplace(null)}
        >
          <section className="card">
            <h2 id="replace-title">選擇要替換的地點</h2>
            {list.map((l, i) => (
              <button
                key={i}
                onClick={() => {
                  setList(list.map((v, j) => (j === i ? inspect(replace) : v)));
                  setActive(i);
                  setMoney((prev) => {
                    const next = { ...prev };
                    delete next[l.p.id];
                    return next;
                  });
                  setReplace(null);
                  go(0);
                }}
              >
                {letter(i)}　{l.p.name}
              </button>
            ))}
            <button onClick={() => setReplace(null)}>取消</button>
          </section>
        </dialog>
      )}
      {page === 0 ? (
        <div role="main" style={{"--panel-height":panelHeight+"dvh"} as React.CSSProperties} className={"explore " + view + " sheet-" + sheet}>
          <div className="viewbar" role="group" aria-label="探索版面">
            {(
              [
                ["split", "並列", Columns2],
                ["mapOnly", "地圖", MapIcon],
                ["infoOnly", "資訊", List],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                type="button"
                key={id}
                aria-pressed={view === id}
                aria-controls={
                  id === "mapOnly"
                    ? "map-panel"
                    : id === "infoOnly"
                      ? "info-panel"
                      : "map-panel info-panel"
                }
                onClick={() => {
                  setView(id);
                  setSheet("half");
                  if (id === "infoOnly") collapse(false);
                  window.scrollTo(0, 0);
                }}
              >
                <Icon aria-hidden="true" />
                {label}
              </button>
            ))}
            <strong aria-live="polite" aria-atomic="true">
              {letter(active)} · {d.p.name}
            </strong>
          </div>
          <aside
            id="info-panel"
            role="region"
            aria-label="生活圈資訊"
            onKeyDown={(e) => {
              if (
                e.key === "Escape" &&
                !searching &&
                view === "split" &&
                handle.current?.offsetHeight
              ) {
                setSheet("half");
                handle.current.focus();
              }
            }}
          >
            <button
              className="drawerHandle"
              ref={handle}
              aria-expanded={sheet !== "mini"}
              onPointerDown={(e) => {
                swipe.current = e.clientY;
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerCancel={() => {
                swipe.current = null;
              }}
              onPointerUp={(e) => {
                if (swipe.current === null) return;
                const dy = e.clientY - swipe.current;
                if (Math.abs(dy) > 22) {
                  setSheet(
                    dy > 0
                      ? sheet === "full"
                        ? "half"
                        : "mini"
                      : sheet === "mini"
                        ? "half"
                        : "full",
                  );
                  swipe.current = null;
                }
              }}
              onClick={(e) => {
                if (e.detail === 0 || swipe.current !== null)
                  setSheet(
                    sheet === "mini"
                      ? "half"
                      : sheet === "half"
                        ? "full"
                        : "mini",
                  );
              }}
            >
              {sheet === "mini"
                ? "展開生活圈"
                : sheet === "half"
                  ? "展開詳細資訊"
                  : "收合生活圈"}
            </button>
            <label className="panelSize">面板高度 {panelHeight}%<input type="range" min="38" max="70" value={panelHeight} onChange={e=>resizePanel(+e.target.value)}/></label>
            <div className="quickPlaces">
              {list.map((l, i) => (
                <button
                  key={l.p.id}
                  aria-pressed={active === i}
                  onClick={() => setActive(i)}
                >
                  {letter(i)} · {l.p.name}
                </button>
              ))}
              <button onClick={() => go(1)}>比較全部</button>
            </div>
            <div className="placeStepper">
              <button
                disabled={active === 0}
                onClick={() => setActive(active - 1)}
              >
                上一處
              </button>
              <b>
                {active + 1} / {list.length}
              </b>
              <button
                disabled={active === list.length - 1}
                onClick={() => setActive(active + 1)}
              >
                下一處
              </button>
            </div>
            <div className="heading">
              <h1>探索生活圈</h1>
              {!data.extension && (
                <small role="status">
                  {world.pending
                    ? "新北資料載入中，目前先查臺北。"
                    : "新北資料未載入，目前只查臺北。"}
                </small>
              )}
              {!!data.retained?.length && <small>{retainedText(data)}</small>}
              <p>
                搜尋地標或點選地圖，最多比較 4
                個位置。收藏公開地標後可從住所收藏快速比較。
              </p>
            </div>
            {picker}
            {switcher}
            <Nearby
              key={list.map((l) => l.p.id).join("|")}
              list={list}
              points={points}
              radius={radius}
            />
            <Shortlist
              current={d.p}
              store={savedHomes}
              select={select}
              compare={(items) => {
                setList(items.map(inspect));
                setActive(0);
                setMoney({});
                setMode("僅比較周邊");
                setStrict(false);
                setLimit(0);
                setPersonal(false);
                setMessage("已載入住所收藏");
                go(1);
              }}
            />
            <Rentals place={d.p} locate={ll=>{custom(ll);setView("split");document.getElementById("map-panel")?.scrollIntoView({block:"center"})}}/>
            <Backup pins={savedHomes.pins} points={points} replace={savedHomes.replace}/>
            <Visits key={savedHomes.revision} items={savedHomes.pins.map(inspect)}
              pins={savedHomes.pins}
              commute={() => go(4)}
              compare={(items) => {
                setList(items.map(inspect));
                setMoney({});
                setActive(0);
                setMode("僅比較周邊");
                setStrict(false);
                setLimit(0);
                setPersonal(false);
                go(1);
              }}
            />
            <button
              className="fold"
              aria-controls="place-details"
              aria-expanded={!collapsed}
              onClick={() => collapse(!collapsed)}
            >
              {collapsed ? "查看生活圈明細" : "收合生活圈明細"}
            </button>
            <div
              id="place-details"
              className={"place " + (collapsed ? "closed" : "")}
            >
              <small>
                {d.isNew ? "新北市" : "臺北市"}
                {d.area}　/　{d.p.kind === "pin" ? "自訂落點" : "公共地標"}
              </small>
              <h2>{d.p.name}</h2>
              <div className="placeMetrics">
                {raw(d)
                  .slice(0, 3)
                  .map((v, i) => (
                    <div key={i}>
                      <small>{labels[i + 1]}</small>
                      <strong>{v}</strong>
                    </div>
                  ))}
              </div>
              <details className="areaBrief">
                <summary>{d.area}生活摘要</summary>
                <small>
                  發布批次 {housing.periods.join("、")}
                  。區內住宅行情與目前落點周邊分開計算。房價為發布批次中的區域中位數，單位為萬元／坪。
                </small>
                <p>
                  {housing.byArea[d.area!]
                    ?.filter((x) => x[3])
                    .map((x) => x[0] + " " + x[3])
                    .join(" · ") || "房價樣本不足"}
                </p>
                <p>
                  {raw(d)
                    .map((v, i) => labels[i + 1] + " " + v)
                    .join(" · ")}
                </p>
              </details>
              {d.isNew && (
                <p>
                  新北快照 {stamp(data.extension!.checked).slice(0, 10)} ·
                  捷運部分涵蓋，公園與餐飲缺定位資料。這三項不計分。
                </p>
              )}
              <div className="circletools" role="group" aria-label="生活圈半徑">
                {[300, 500, 1000].map((r) => (
                  <button
                    key={r}
                    aria-pressed={r === radius}
                    onClick={() => setRadius(r)}
                  >
                    {r} m
                  </button>
                ))}
              </div>
              {local && (
                <small aria-live="polite" className="local-counts">
                  圈內{d.isNew || d.edge < radius + 4 ? "已知" : ""}捷運出口{" "}
                  {local.counts[0]} · 單車站 {local.counts[1]}
                  {d.regionalEdge < radius + 4 ? "（部分涵蓋）" : ""}
                  {!d.isNew && d.edge >= radius + 4 && (
                    <>
                      {" "}
                      · 公園 {local.counts[2]} · 餐飲
                      {local.foodStatus === "ready"
                        ? "估計 " + local.low + "～" + local.high + " 處"
                        : local.foodStatus === "failed"
                          ? "載入失敗"
                          : "載入中"}
                    </>
                  )}
                  <br />
                  半徑只改變圈內統計。下方距離與評分維持共同標準。
                </small>
              )}
              {d.edge < 1504 && <p>鄰近市界，部分範圍可能超出資料涵蓋。</p>}
              {symbols.map((Icon, i) => {
                const s = d.stations[i];
                return (
                  <div className={"metric m" + i} key={i}>
                    <span>
                      <Icon />
                    </span>
                    <div>
                      <strong>{labels[i + 1]}</strong>
                      <small>
                        {d.isNew && i === 2
                          ? "區內名錄 " +
                            (data.extension!.parkDirectory[d.area!] ?? "未列") +
                            "（無座標）"
                          : d.isNew && i === 3
                            ? "缺少可比的餐飲座標"
                            : d.isNew && i === 0
                              ? s.nearest
                                ? s.nearest.name +
                                  " · 已知 " +
                                  Math.round(s.d) +
                                  " m"
                                : "名錄內查無鄰近出口"
                              : s
                                ? (s.nearest?.name ??
                                    "搜尋半徑 " + s.max + " m") +
                                  (s.nearest?.enabled === false
                                    ? "（快照停用）"
                                    : "")
                                : d.foodStatus !== "ready"
                                  ? "500 m 半徑 · " + raw(d)[3]
                                  : "500 m 半徑 · 估計 " +
                                    d.low +
                                    "～" +
                                    d.high +
                                    " 處"}
                      </small>
                    </div>
                    <b>{raw(d)[i]}</b>
                  </div>
                );
              })}
              <small>直線距離 · 公園採代表點 · 登記地點可能未營業</small>
              <details>
                <summary>
                  行政區住宅成交行情 <ChevronDown />
                </summary>
                <p>民國 {housing.periods.join("、")} 發布批次 · 萬元／坪</p>
                {!housing.byArea[d.area!]?.length && (
                  <p>樣本不足，未揭露價格。</p>
                )}
                {(housing.byArea[d.area!] ?? []).map(
                  ([type, n, q1, mid, q3]) => (
                    <p key={type}>
                      {type} · {n} 筆<br />
                      {mid
                        ? "中位數 " +
                          mid +
                          "（中間 50% " +
                          q1 +
                          "～" +
                          q3 +
                          "）"
                        : "樣本偏少"}
                    </p>
                  ),
                )}
                <small>僅供區域背景參考，未納入落點評分。</small>
              </details>
            </div>
            <button className="cta" onClick={() => go(1)}>
              比較 {list.length} 個地點 <ArrowRight />
            </button>
          </aside>
          <Deferred name="地圖">
            <MapPanel
              radius={radius}
              data={data}
              points={points}
              favorites={savedHomes.pins}
              selected={d.p}
              places={places}
              onSelect={select}
              onPin={custom}
            />
          </Deferred>
          <nav className="thumbNav" aria-label="探索快捷">
            <button onClick={()=>{setView("split");setSheet("mini");document.getElementById("map-panel")?.scrollIntoView({block:"center"})}}>看地圖</button>
            <button onClick={()=>{setActive((active+1)%list.length);setView("split");setSheet("half")}}>下一站</button>
            <button onClick={()=>{setView("split");setSheet("full");requestAnimationFrame(()=>{const panel=document.querySelector<HTMLDetailsElement>("#rentals");if(panel){panel.open=true;panel.scrollIntoView({block:"start"})}})}}>看屋</button>
            <button onClick={()=>go(4)}>查通勤</button>
          </nav>
        </div>
      ) : page === 7 ? null : world.pending && page !== 4 && page !== 5 ? (
        <Skeleton />
      ) : (
        <main>
          <Back />
          <h1>{tabs[page]}</h1>
          {page === 1 && (
            <>
              <p>
                依共同可用項目重算權重。分數反映你選擇的條件，非城市官方評比。
              </p>
              {pending ? (
                <p className="publicPrint">餐飲載入中，請稍後再列印。</p>
              ) : (
                <PublicPrint table={report()} />
              )}
              {switcher}
              {picker}
              <div className="comparison">
                <section className="card settings">
                  <h2>
                    <SlidersHorizontal />
                    調整偏好
                  </h2>
                  {list.some((l) => l.isNew) && (
                    <div className="note">
                      新北缺少完整捷運、公園及餐飲涵蓋。可比較單車與自行輸入的價格。
                      <button
                        onClick={() => {
                          setPrefs([50, 0, 50, 0, 0]);
                          if (!priced) setMode("租屋月租（元）");
                          setLimit(0);
                        }}
                      >
                        預算與單車
                      </button>
                    </div>
                  )}
                  <div className="presets">
                    {Object.entries(presets).map(([key, v]) => (
                      <button
                        className={prefs.join() === v.join() ? "blue" : ""}
                        key={key}
                        onClick={() => setPrefs(v)}
                      >
                        {key}
                      </button>
                    ))}
                  </div>
                  <select
                    aria-label="價格方式"
                    value={mode}
                    onChange={(e) => {
                      setMode(e.target.value);
                      setPersonal(false);
                      setStrict(false);
                      setMoney({});
                      setBudget(
                        e.target.value === "買房總價（萬元）" ? 1800 : 20000,
                      );
                    }}
                  >
                    {["僅比較周邊", "租屋月租（元）", "買房總價（萬元）"].map(
                      (v) => (
                        <option key={v}>{v}</option>
                      ),
                    )}
                  </select>
                  {priced && (
                    <>
                      <label>
                        預算
                        <input
                          type="number"
                          min="1"
                          value={budget || ""}
                          onChange={(e) => setBudget(Number(e.target.value))}
                        />
                      </label>
                      {list.map((l, i) => (
                        <label key={i}>
                          {letter(i)} 價格
                          <input
                            type="number"
                            min="1"
                            value={money[l.p.id] || ""}
                            onChange={(e) =>
                              setMoney({
                                ...money,
                                [l.p.id]: Number(e.target.value),
                              })
                            }
                          />
                        </label>
                      ))}
                      <label>
                        <input
                          type="checkbox"
                          checked={strict}
                          onChange={(e) => setStrict(e.target.checked)}
                        />
                        排除超出預算
                      </label>
                    </>
                  )}
                  <label>
                    捷運距離上限
                    <select
                      value={limit}
                      onChange={(e) => setLimit(Number(e.target.value))}
                    >
                      {[0, 300, 500, 800, 1000, 1500].map((n) => (
                        <option key={n} value={n}>
                          {n ? n + " m" : "不限"}
                        </option>
                      ))}
                    </select>
                  </label>
                  {labels.map(
                    (l, i) =>
                      (i !== 0 || priced) && (
                        <label className="slider" key={i}>
                          {l}
                          <b>{Number(prefs[i].toFixed(3))} 份</b>
                          <input
                            type="range"
                            min="0"
                            max="100"
                            value={Math.round(prefs[i])}
                            onChange={(e) =>
                              setPrefs(
                                prefs.map((n, j) =>
                                  i === j ? Number(e.target.value) : n,
                                ),
                              )
                            }
                          />
                        </label>
                      ),
                  )}
                  <small>
                    {effective.filter((n) => n > 0).length < 2 && (
                      <strong role="alert">請至少給兩項正權重。</strong>
                    )}
                    {priced &&
                      (!(budget > 0) ||
                        list.some((l) => money[l.p.id] <= 0)) && (
                        <strong role="alert">
                          價格與預算必須大於零，請使用相同單位。
                        </strong>
                      )}
                    共同資料覆蓋{" "}
                    {Number((comparison.coverage * 100).toFixed(3))}% · 至少 80%
                    及兩項有效指標
                  </small>
                </section>
                <section className="card">
                  <h2>生活圈評分</h2>
                  <small>
                    快照 {revision} · 公園 {parkDate.slice(0, 10)}
                    {data.retained?.includes("parks")
                      ? "（沿用前版）"
                      : overdue
                        ? "（待更新）"
                        : ""}
                  </small>
                  <button
                    className="printReport"
                    disabled={pending}
                    onClick={() => window.print()}
                  >
                    列印周邊報告
                  </button>
                  {list.map((l, i) => {
                    const j = included.indexOf(i);
                    return (
                      <div
                        key={l.p.id}
                        className={
                          "score" +
                          (ranked &&
                          j >= 0 &&
                          tied(order.find((o) => o.i === j)!.gap)
                            ? " leading"
                            : "")
                        }
                      >
                        <strong>
                          {letter(i)}　{l.p.name}
                        </strong>
                        <b>
                          {flags[i] ||
                            "符合 · " + scoreText(comparison.totals[j])}
                        </b>
                        <div>
                          <i
                            style={{
                              background: palette[i],
                              width: (comparison.totals[j] || 0) + "%",
                            }}
                          />
                        </div>
                        {ranked &&
                          j >= 0 &&
                          (() => {
                            const gaps = effective
                              .flatMap((_, k) => {
                                if (!comparison.normalized[k]) return [];
                                const others = eligible.filter(
                                  (_, idx) => idx !== j,
                                );
                                return [
                                  {
                                    name: labels[k],
                                    gap:
                                      scores[i][k]! -
                                      others.reduce(
                                        (n, row) => n + row[k]!,
                                        0,
                                      ) /
                                        others.length,
                                  },
                                ];
                              })
                              .sort((a, b) => b.gap - a.gap);
                            const best = gaps[0],
                              worst = gaps.at(-1)!;
                            return (
                              <p className="tradeOff">
                                {tied(order.find((o) => o.i === j)!.gap)
                                  ? "◆ 最高分 · "
                                  : ""}
                                與其他合格地點平均相比 ｜{" "}
                                {best.gap > 0
                                  ? best.name +
                                    " 高 " +
                                    best.gap.toFixed(1) +
                                    " 分"
                                  : "沒有較高項目"}{" "}
                                ·{" "}
                                {worst.gap < 0
                                  ? worst.name +
                                    " 低 " +
                                    (-worst.gap).toFixed(1) +
                                    " 分"
                                  : "沒有較低項目"}
                              </p>
                            );
                          })()}
                        {ranked && j >= 0 && (
                          <Strengths
                            values={scores[i]}
                            weights={comparison.normalized}
                          />
                        )}
                        {comparison.valid &&
                          j >= 0 &&
                          bounds[j][1] > bounds[j][0] && (
                            <small>
                              餐飲格網估計範圍{" "}
                              {bounds[j].map(scoreText).join("～")} 分
                            </small>
                          )}
                      </div>
                    );
                  })}
                  {!pending && list.length > 1 && (
                    <details className="sensitivity">
                      <summary>條件試算 · 排名會改變嗎？</summary>
                      <p>
                        目前 {previewOrder(1, effective)} ·
                        同分以等號標記。每次僅改一項。
                      </p>
                      {priced ? (
                        [0.9, 1.1].map((mult) => (
                          <p key={mult}>
                            預算 {mult < 1 ? "−10%" : "+10%"} ｜{" "}
                            {previewOrder(mult, effective)}
                          </p>
                        ))
                      ) : (
                        <p>切換租屋或購屋模式可比較預算增減。</p>
                      )}
                      {labels.slice(1).map((name, i) => (
                        <p key={name}>
                          {name}權重加 10 ｜{" "}
                          {previewOrder(
                            1,
                            effective.map((v, k) => (k === i + 1 ? v + 10 : v)),
                          )}
                        </p>
                      ))}
                    </details>
                  )}
                  <Radar list={list} colors={palette} />
                  {ranked && overlap && (
                    <p>部分分數範圍重疊，格網邊界的餐飲估計可能改變排名。</p>
                  )}
                  {pending ? (
                    <p role="status">餐飲載入中，分數暫定，完成後可匯出。</p>
                  ) : !ranked ? (
                    <p>
                      需要兩個符合條件的地點與足夠的共同資料。請核對價格、權重和硬條件。
                    </p>
                  ) : (
                    <>
                      <ol className="ranking" aria-label="生活圈排序">
                        {order.map(({ i, gap, factor, delta }, j) => (
                          <li key={i}>
                            <strong>
                              {letter(included[i])}　{list[included[i]].p.name}
                            </strong>
                            {j === 0 ? (
                              " · " + scoreText(comparison.totals[i]) + " 分"
                            ) : tied(gap) ? (
                              " · 並列第一"
                            ) : (
                              <details>
                                <summary>
                                  {gap < 1 ? "接近 · " : ""}與首名差{" "}
                                  {gap.toFixed(2)} 分，主要差在
                                  {labels[factor]}
                                </summary>
                                {delta.map((v, k) => (
                                  <p key={k}>
                                    {labels[k]}　{v > 0 ? "+" : ""}
                                    {v.toFixed(2)}
                                  </p>
                                ))}
                                <small>
                                  首名減此地，正值代表首名較高。各項分別四捨五入。
                                </small>
                              </details>
                            )}
                          </li>
                        ))}
                      </ol>
                    </>
                  )}
                  {!pending && (
                    <ScoreLab
                      rows={eligible}
                      ids={included}
                      weights={effective}
                      apply={(w) =>
                        setPrefs(priced ? w : [prefs[0], ...w.slice(1)])
                      }
                    />
                  )}
                  <h3>原始值與加權貢獻</h3>
                  <div
                    className="scroll"
                    tabIndex={0}
                    role="region"
                    aria-label="原始值與加權貢獻"
                  >
                    <table>
                      <thead>
                        <tr>
                          <th>項目</th>
                          {list.map((_, i) => (
                            <th key={i}>{letter(i)}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {labels.map(
                          (name, i) =>
                            (priced || i > 0) && (
                              <tr key={i}>
                                <td>
                                  {name}
                                  <small>
                                    {(comparison.normalized[i] * 100).toFixed(
                                      1,
                                    )}
                                    %
                                  </small>
                                </td>
                                {list.map((l, j) => (
                                  <td key={j}>
                                    {i ? raw(l)[i - 1] : money[l.p.id] || "—"}
                                    <small>
                                      標準分 {scoreText(scores[j][i])}
                                    </small>
                                    <small>
                                      {!flags[j] &&
                                      comparison.valid &&
                                      comparison.normalized[i]
                                        ? comparison.contributions[
                                            included.indexOf(j)
                                          ][i].toFixed(2) + " 分"
                                        : "未計分"}
                                    </small>
                                  </td>
                                ))}
                              </tr>
                            ),
                        )}
                      </tbody>
                    </table>
                  </div>
                  <div className="actions">
                    <button onClick={share}>
                      <Link2 />
                      分享公開地標
                    </button>
                    <button
                      disabled={pending}
                      onClick={() => savePng(report())}
                    >
                      周邊 PNG
                    </button>
                    <button disabled={pending} onClick={exportCsv}>
                      <Download />
                      {personal ? "含價格 CSV" : "周邊 CSV"}
                    </button>
                  </div>
                  {priced && (
                    <label>
                      <input
                        type="checkbox"
                        checked={personal}
                        onChange={(e) => setPersonal(e.target.checked)}
                      />{" "}
                      CSV 加入私人價格、預算、條件與總分
                    </label>
                  )}
                  <small>
                    周邊報告移除價格、預算及硬條件後重算。自訂位置不含座標。
                  </small>
                  <div className="actions">
                    <button onClick={() => favorite("save")}>
                      收藏至此裝置
                    </button>
                    <button onClick={() => favorite("load")}>載入收藏</button>
                    <button
                      onClick={() => {
                        if (
                          confirm(
                            "清除此裝置收藏、看房筆記、進度、試算摘要、價格與個人落點，回到預設地點？獨立租屋物件與照片將保留，請在物件比較報告中另行刪除。",
                          )
                        )
                          favorite("clear");
                      }}
                    >
                      清除並重設
                    </button>
                  </div>
                </section>
              </div>
            </>
          )}
          {page === 2 && (
            <Areas
              data={data}
              points={points}
              area={pickArea}
              setArea={setArea}
              onSelect={select}
            />
          )}
          {page === 6 && (
            <Deferred name="選址">
              <Recommend
                data={data}
                spatial={spatial}
                places={places}
                onCompare={(items) => {
                  setList(items.map(inspect));
                  setActive(0);
                  setMoney({});
                  setMode("僅比較周邊");
                  setStrict(false);
                  setLimit(0);
                  go(1);
                }}
              />
            </Deferred>
          )}
          {page === 5 && (
            <Deferred name="居住比較">
              <Living list={list} />
            </Deferred>
          )}
          {page === 4 && (
            <Deferred name="通勤試辦">
              <Commute places={places} pins={savedHomes.pins} />
            </Deferred>
          )}
          {page === 3 && (
            <Deferred name="資料報告">
              <Report
                data={data}
                revision={revision}
                parkDate={parkDate}
                daily={daily}
                dormant={dormant}
                overdue={overdue}
              />
            </Deferred>
          )}
        </main>
      )}
    </>
  );
}
rememberScroll();
root.render(<Root />);
