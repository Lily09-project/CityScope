import { useEffect, useMemo, useRef, useState } from "react";
import { Bike, Plus, TrainFront, Trees } from "lucide-react";
import { district, unproject, type Data, type Place } from "./model.ts";
import { NewTaipeiPoints } from "./NewTaipeiPoints.tsx";

const step = 24;
const groups = [
  ["metro", "捷運出口", TrainFront],
  ["bike", "單車站", Bike],
  ["parks", "公園", Trees],
] as const;
type Group = (typeof groups)[number][0] | "grid";

function cells(data: Data, name: string) {
  const points = data.areas[name].flat(),
    xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  const items: Place[] = [];
  for (
    let x = Math.floor(Math.min(...xs) / 500) * 500 + 250;
    x <= Math.max(...xs);
    x += 500
  )
    for (
      let y = Math.floor(Math.min(...ys) / 500) * 500 + 250;
      y <= Math.max(...ys);
      y += 500
    ) {
      if (district(data, [x, y]) !== name) continue;
      const id = Math.floor(x / 500) + "-" + Math.floor(y / 500);
      items.push({
        id,
        name: "探索格 " + id,
        xy: [x, y],
        ll: unproject([x, y]),
        kind: "pin",
      });
    }
  return items;
}

export function Areas({
  data,
  points,
  area,
  setArea,
  onSelect,
}: {
  data: Data;
  points: Place[];
  area: string;
  setArea: (name: string) => void;
  onSelect: (p: Place) => void;
}) {
  const [group, setGroup] = useState<Group>("metro"),
    [word, setWord] = useState(""),
    [limit, setLimit] = useState(step);
  const list = useRef<HTMLDivElement>(null),
    next = useRef(-1);
  const inside = useMemo(
    () => points.filter((p) => district(data, p.xy) === area),
    [data, points, area],
  );
  const counts = groups.map(
    ([kind]) => inside.filter((p) => p.kind === kind).length,
  );
  // Some districts have no metro. Open the first group that has places.
  const open: Group =
    group === "grid" || counts[groups.findIndex(([k]) => k === group)]
      ? group
      : (groups.find((_, i) => counts[i])?.[0] ?? "grid");
  const items = useMemo(() => {
    const clean = (s: string) =>
      s
        .normalize("NFKC")
        .replaceAll("台", "臺")
        .replace(/\s/g, "")
        .toLowerCase();
    return (
      open === "grid"
        ? cells(data, area)
        : inside.filter((p) => p.kind === open)
    ).filter((p) => clean(p.name).includes(clean(word)));
  }, [data, area, open, inside, word]);
  useEffect(() => {
    // Continue from the first added place, also when the button is gone.
    if (next.current >= 0)
      list.current?.querySelectorAll("button")[next.current]?.focus();
    next.current = -1;
  }, [limit]);
  function show(change: () => void) {
    change();
    setLimit(step);
  }
  const rest = items.length - limit;
  return (
    <section className="card">
      <h2>依行政區找位置</h2>
      <div className="actions">
        <select
          aria-label="行政區"
          value={area}
          onChange={(e) => show(() => setArea(e.target.value))}
        >
          {Object.keys(data.areas).map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <input
          type="search"
          className="filter"
          aria-label="篩選名稱"
          placeholder={"在" + area + "內篩選名稱"}
          value={word}
          onChange={(e) => show(() => setWord(e.target.value))}
        />
      </div>
      <div className="actions" role="group" aria-label="地點類型">
        {groups.map(([kind, label, Icon], i) => (
          <button
            key={kind}
            aria-pressed={open === kind}
            className={open === kind ? "blue" : ""}
            disabled={!counts[i]}
            onClick={() => show(() => setGroup(kind))}
          >
            <Icon />
            {label} {counts[i]}
          </button>
        ))}
        <button
          aria-pressed={open === "grid"}
          className={open === "grid" ? "blue" : ""}
          onClick={() => show(() => setGroup("grid"))}
        >
          500 m 格網
        </button>
      </div>
      {open === "grid" && (
        <p>探索格為 500 公尺方格的中心，可能落在山地或河川。</p>
      )}
      <p role="status">
        {items.length
          ? "共 " +
            items.length +
            " 處，顯示 " +
            Math.min(limit, items.length) +
            " 處"
          : "沒有符合的地點，請換個名稱或類型。"}
      </p>
      <div className="areas" ref={list}>
        {items.slice(0, limit).map((p) => (
          <button key={p.id} onClick={() => onSelect(p)}>
            {p.name}
            <Plus />
          </button>
        ))}
      </div>
      {rest > 0 && (
        <button
          className="more"
          onClick={() => {
            next.current = limit;
            setLimit(limit + step);
          }}
        >
          再顯示 {Math.min(step, rest)} 處，還有 {rest} 處
        </button>
      )}
      {data.extension?.areas[area] && (
        <NewTaipeiPoints area={area} word={word} onSelect={onSelect} />
      )}
    </section>
  );
}
