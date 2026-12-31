import { useMemo, useState } from "react";
import type { Place, Details } from "./model.ts";
import { labels } from "./model.ts";
import { notebookKey, notes } from "./plans.ts";
import { Star } from "lucide-react";
const storageKey = "cityscope-shortlist-v1";
function readIds(): string[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    return Array.isArray(ids)
      ? Array.from(
          new Set(
            ids.filter(
              (id): id is string =>
                typeof id === "string" &&
                id.length < 500 &&
                !id.startsWith("custom"),
            ),
          ),
        ).slice(0, 4)
      : [];
  } catch {
    return [];
  }
}
export function useShortlist(index: { get(id: string): Place | undefined }) {
  const [ids, setIds] = useState(readIds);
  const [note, notify] = useState("");
  const pins = useMemo(
    () =>
      Array.from(
        new Set(
          ids
            .map((id) => index.get(id))
            .filter((p): p is Place => !!p && p.kind !== "pin"),
        ),
      ),
    [ids, index],
  );
  const without = (id: string) =>
    ids.filter((old) => index.get(old)?.id !== id);
  const save = (next: string[], confirmed = false) => {
    try {
      const records = notes();
      const removed = ids
        .filter((id) => !next.includes(id))
        .map((id) => index.get(id)?.id ?? id);
      if (
        !confirmed &&
        ids.length === 1 &&
        !next.length &&
        removed.some(
          (id) =>
            Object.values(records[id] ?? {}).some(Boolean),
        ) &&
        !confirm("移除最後一個收藏也會清除看房筆記與摘要，繼續嗎？")
      )
        return;
      if (
        next.length &&
        removed.some(
          (id) =>
            Object.values(records[id] ?? {}).some(Boolean),
        ) &&
        !confirm("移除這個收藏也會刪除看房筆記、進度與試算摘要，繼續嗎？")
      )
        return;
      for (const old of ids)
        if (!next.includes(old)) delete records[index.get(old)?.id ?? old];
      if (!next.length) localStorage.removeItem(notebookKey);
      else if (ids.some((old) => !next.includes(old)))
        localStorage.setItem(notebookKey, JSON.stringify(records));
      if (next.length) localStorage.setItem(storageKey, JSON.stringify(next));
      else localStorage.removeItem(storageKey);
      setIds(next);
      notify(
        next.length
          ? "已在本機收藏 " + next.length + " 個地標"
          : "已清空住所收藏",
      );
    } catch {
      notify("無法儲存，請檢查瀏覽器設定。");
    }
  };
  const [revision,bump]=useState(0)
  function replace(next:string[]){
    localStorage.setItem(storageKey,JSON.stringify(next))
    setIds(next);bump(v=>v+1);notify("已還原收藏")
  }
  return { pins, ids, note, save, without, replace, revision };
}
export function Shortlist({
  current,
  store,
  compare,
  select,
}: {
  current: Place;
  store: ReturnType<typeof useShortlist>;
  compare: (items: Place[]) => void;
  select: (p: Place) => void;
}) {
  const { pins, ids, save, note } = store;
  const saved = pins.includes(current) || pins.some((p) => p.id === current.id);
  const missing = ids.length !== pins.length;
  return (
    <div className="shortlist">
      {current.kind !== "pin" && (
        <button
          type="button"
          aria-pressed={saved}
          disabled={!saved && ids.length === 4}
          onClick={() =>
            save(saved ? store.without(current.id) : [...ids, current.id])
          }
        >
          <Star aria-hidden="true" fill={saved ? "currentColor" : "none"} />
          {saved ? "取消收藏" : "收藏住所"}
        </button>
      )}
      <details>
        <summary>住所收藏（{pins.length}／4）</summary>
        <small>
          先在地圖切換兩個以上公開地標，逐一按「收藏住所」，再按「比較收藏住所」。只在此瀏覽器保留公開地標，不保存私人落點和價格。載入比較將替換目前清單並重設價格。
        </small>
        {missing && <p>部分收藏尚未載入或已失效。請等新北資料載入後再試。</p>}
        {pins.map((p) => (
          <div key={p.id}>
            <button onClick={() => select(p)}>{p.name}</button>
            <button
              aria-label={"取消收藏" + p.name}
              onClick={() => save(store.without(p.id))}
            >
              移除
            </button>
          </div>
        ))}
        {ids.length === 4 && <small>已達上限，請先移除一個地標。</small>}
        <button
          disabled={pins.length < 2 || missing}
          onClick={() => compare(pins)}
        >
          比較收藏住所
        </button>
        {ids.length > 0 && (
          <button
            onClick={() => {
              if (confirm("清空本機住所收藏及對應的看房筆記、進度與試算摘要？"))
                save([], true);
            }}
          >
            清空住所收藏
          </button>
        )}
      </details>
      <small role="status">{note}</small>
    </div>
  );
}
const axes = ["捷運", "單車", "公園", "餐飲"];
export function Radar({ list, colors }: { list: Details[]; colors: string[] }) {
  const pos = (i: number, n: number) => [
    140 + [0, 1, 0, -1][i] * n,
    122 + [-1, 0, 1, 0][i] * n,
  ];
  return (
    <details className="radar">
      <summary>生活機能雷達圖</summary>
      <small>
        顯示未加權的周邊指標，中心 0、外圈 100。資料不足時只標示已有分數的點。
      </small>
      <svg viewBox="-12 -6 304 256" aria-hidden="true">
        {[25, 50, 75, 100].map((n) => (
          <polygon
            key={n}
            points={axes.map((_, i) => pos(i, n).join(",")).join(" ")}
            fill="none"
            stroke="currentColor"
            opacity=".25"
          />
        ))}
        {axes.map((label, i) => {
          const [x, y] = pos(i, i % 2 ? 125 : 114);
          return (
            <text
              key={i}
              x={x}
              y={y + 4}
              textAnchor="middle"
              fill="currentColor"
              fontSize="13"
            >
              {label}
            </text>
          );
        })}
        {list.map(({ p, values }, j) => (
          <g key={p.id} fill={colors[j]} stroke={colors[j]}>
            {values.every((x) => x !== null) && (
              <polygon
                points={values.map((x, i) => pos(i, x!).join(",")).join(" ")}
                fillOpacity=".09"
                strokeWidth="2.5"
                strokeDasharray={["none", "6 3", "2 3", "9 2 2 2"][j]}
              />
            )}
            {values.map((x, i) =>
              x === null ? null : (
                <circle key={i} cx={pos(i, x)[0]} cy={pos(i, x)[1]} r="3" />
              ),
            )}
          </g>
        ))}
      </svg>
      {list.map(({ p, values }, i) => (
        <p key={p.id}>
          <b
            style={{
              borderInlineStart: "5px solid " + colors[i],
              paddingLeft: 6,
            }}
          >
            {"ABCD"[i]} · {p.name}
          </b>
          <br />
          {values
            .map(
              (x, j) =>
                axes[j] + " " + (x === null ? "資料不足" : x.toFixed(1)),
            )
            .join(" · ")}
        </p>
      ))}
    </details>
  );
}
export function Strengths({
  values,
  weights,
}: {
  values: (number | null)[];
  weights: number[];
}) {
  const used = weights
    .flatMap((w, i) =>
      w && values[i] !== null ? [{ name: labels[i], v: values[i]! }] : [],
    )
    .sort((a, b) => b.v - a.v);
  if (used.length < 2) return null;
  const weak = used.at(-1)!;
  return (
    <small>
      {used[0].v === weak.v
        ? "各項原始分數相同"
        : `原始分數最高為${used[0].name} ${used[0].v.toFixed(1)}，最低為${weak.name} ${weak.v.toFixed(1)}`}
    </small>
  );
}
