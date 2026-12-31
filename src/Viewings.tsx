import { useState } from "react";
import { notes, updateNote, viewing, type Note } from "./plans.ts";
import { distance, kinds, labels, type Place, type Details } from "./model.ts";
import {Rating,Board} from "./Board.tsx"
function ViewNote({ p,refresh }: { p: Place, refresh:()=>void }) {
  const [data, set] = useState<Note>(() => notes()[p.id] ?? {});
  const [message, status] = useState("");
  function change(next: Note) {
    set({ ...data, ...next });
    status(updateNote(p.id, next) ? "已存於本機" : "未能儲存，僅本次頁面有效");
    refresh()
  }
  return (
    <article className="visitCard">
      <h2>{p.name}</h2>
      <label>
        看房進度
        <select
          value={data.stage ?? "待看"}
          onChange={(e) => change({ stage: e.target.value })}
        >
          {["待看", "已看", "考慮中", "淘汰"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label>
        個人筆記
        <textarea
          autoComplete="off"
          rows={2}
          maxLength={600}
          value={data.memo ?? ""}
          onChange={(e) => change({ memo: e.target.value })}
        />
      </label>
      <p>{data.summary || "在雙人通勤載入收藏後，可儲存月費與通勤摘要。"}</p>
      {data.summary && (
        <button onClick={() => change({ summary: "" })}>移除摘要</button>
      )}
      <Rating data={data} change={change}/>
      <small>{message}</small>
    </article>
  );
}
export function Visits({
  items,
  pins,
  compare,
  commute,
}: {
  pins: Place[];
  items: Details[];
  compare: (p: Place[]) => void;
  commute: () => void;
}) {
  const [start, choose] = useState("");
  const [,refresh]=useState(0)
  const trip = viewing(
    pins,
    Math.max(
      0,
      pins.findIndex((p) => p.id === start),
    ),
  );
  if (!pins.length) return null;
  return (
    <details className="visits">
      <summary>收藏儀表板 · 看房規劃</summary>
      <p>
        只在這台裝置保存，移除收藏會刪除對應筆記與摘要。試算摘要是上次儲存的結果，不會自動更新。
      </p>
      {pins.length > 1 && trip && (
        <>
          <label>
            看房起點
            <select
              value={trip.best[0].id}
              onChange={(e) => choose(e.target.value)}
            >
              {pins.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <p className="visitRoute">
            {trip.best.map((p) => p.name).join(" → ")} · 約{" "}
            {(trip.length / 1000).toFixed(2)} 公里
          </p>
          <small>
            按直線距離最短排序，不回起點。未計道路、班表及約看時間。
          </small>
          <button onClick={() => compare(pins)}>比較全部收藏並重設條件</button>
        </>
      )}
      <button onClick={commute}>前往通勤試算</button>
      {pins.map((p) => (
        <ViewNote key={p.id} p={p} refresh={()=>refresh(v=>v+1)} />
      ))}
      <Board items={items}/>
    </details>
  );
}
export function Nearby({
  list,
  points,
  radius,
}: {
  list: Details[];
  points: Place[];
  radius: number;
}) {
  const [open, toggle] = useState(false);
  const [choices, choose] = useState([0, 1]);
  if (list.length < 2) return null;
  return (
    <details
      className="nearbyPair"
      onToggle={(e) => toggle(e.currentTarget.open)}
    >
      <summary>雙點地圖 · {radius} m</summary>
      <small>上北下南，同尺度顯示公開點位。新北部分圖層涵蓋不足。</small>
      {open && (
        <div>
          {choices.map((n, j) => {
            const d = list[n] ?? list[j],
              a = d.p.xy;
            const nearby = points.filter(
              (p) => p.kind !== "pin" && distance(p.xy, a) <= radius,
            );
            return (
              <section key={j}>
                <select
                  aria-label={j ? "右側地點" : "左側地點"}
                  value={list.indexOf(d)}
                  onChange={(e) => {
                    const idx = +e.target.value;
                    choose(
                      choices.map((v, i) =>
                        i === j ? idx : v === idx ? list.indexOf(d) : v,
                      ),
                    );
                  }}
                >
                  {list.map((p, i) => (
                    <option key={i} value={i}>
                      {p.p.name}
                    </option>
                  ))}
                </select>
                <svg
                  viewBox="-108 -108 216 216"
                  role="img"
                  aria-label={d.p.name + "周邊點位"}
                >
                  <circle
                    r="100"
                    fill="none"
                    stroke="currentColor"
                    strokeDasharray="3 4"
                  />
                  {nearby.map((p) => (
                    <circle
                      key={p.id}
                      cx={((p.xy[0] - a[0]) * 100) / radius}
                      cy={((a[1] - p.xy[1]) * 100) / radius}
                      r="4"
                      fill={
                        ["#4285dc", "#eb9b30", "#24a684"][
                          kinds.indexOf(p.kind as (typeof kinds)[number])
                        ]
                      }
                    >
                      <title>{p.name}</title>
                    </circle>
                  ))}
                  <path
                    d="M-7 0H7M0 -7V7"
                    stroke="currentColor"
                    strokeWidth="3"
                  />
                </svg>
                {kinds.map((k, i) => (
                  <p key={k}>
                    {["藍", "橙", "綠"][i]} · {labels[i + 1]}{" "}
                    {d.stations[i]?.partial
                      ? "涵蓋不足"
                      : nearby.filter((p) => p.kind === k).length}
                  </p>
                ))}
              </section>
            );
          })}
        </div>
      )}
    </details>
  );
}
