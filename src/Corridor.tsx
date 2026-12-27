import { useState } from "react";
import { journey, stations, cityOf } from "./corridor.ts";
import { dates, type Route } from "./transit.ts";
import { cities } from "./network.ts";
import { airport, updated } from "./tymc.ts";
const clock = (seconds: number) => {
  const minutes = Math.round(seconds / 60),
    hour = Math.floor(minutes / 60);
  return (
    (hour >= 24 ? "次日 " : "") +
    String(hour % 24).padStart(2, "0") +
    ":" +
    String(minutes % 60).padStart(2, "0")
  );
};
export function Corridor({ walk }: { walk: string }) {
  const [from, A] = useState("tymc:A18"),
    [to, B] = useState(stations[4].id),
    [slot, setSlot] = useState(0),
    [busy, setBusy] = useState(false),
    [output, show] = useState<Route | string>("");
  const times = [8, 13, 18, 8, 23, 24, 26];
  const start = times[slot] * 3600;
  async function run() {
    setBusy(true);
    show("正在核對班表…");
    try {
      show(
        await journey(
          from,
          to,
          dates[slot === 3 ? 1 : 0],
          start,
          walk,
          async (c) => {
            const res = await fetch("./metro-" + c + ".json", {
              signal: AbortSignal.timeout(8000),
            });
            if (!res.ok) throw Error();
            return res.json();
          },
        ),
      );
    } catch {
      show("缺少相符的城市資料，無法完整計算。請重試，或改選臺北市內旅次。");
    } finally {
      setBusy(false);
    }
  }
  const route = typeof output === "string" ? null : output;
  let time = start;
  return (
    <details className="corridor">
      <summary>桃園、雙北捷運試算</summary>
      <p>
        依平日與假日班表計算，涵蓋桃園捷運機場線 {airport.length} 站與雙北{" "}
        {stations.length}{" "}
        站。只計站到站的時間，不含票價。進出站與轉乘步行為估時，兩個台北車站之間官方參考為
        10～15 分鐘，以 15
        分鐘計。機場線只查直達的班次，不含中途換直達車。跨日沿用前一服務日。
      </p>
      {[from, to].map((v, i) => (
        <label key={i}>
          {i ? "走廊終點" : "走廊起點"}
          <select
            value={v}
            disabled={busy}
            onChange={(e) => {
              (i ? B : A)(e.target.value);
              show("");
            }}
          >
            <optgroup label="桃園捷運機場線">
              {airport.map((s) => (
                <option key={s.id} value={s.id}>
                  {cities[s.city]} · {s.code} {s.name}
                </option>
              ))}
            </optgroup>
            <optgroup label="臺北捷運">
              {stations.map((s) => (
                <option key={s.id} value={s.id}>
                  {cities[cityOf(s.id)]} · {s.name}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
      ))}
      <label>
        出發時段
        <select
          disabled={busy}
          value={slot}
          onChange={(e) => {
            setSlot(+e.target.value);
            show("");
          }}
        >
          {times.map((h, i) => (
            <option key={i} value={i}>
              {i === 3 ? "假日" : "平日"} · {clock(h * 3600)}
            </option>
          ))}
        </select>
      </label>
      <button disabled={busy} onClick={run}>
        核對走廊旅次
      </button>
      <p role="status">
        {route
          ? route.legs.length
            ? `約 ${Math.round(route.seconds / 60)} 分鐘，${clock(start + route.seconds)} 抵達`
            : "起點與終點相同"
          : (output as string)}
      </p>
      {!!route?.legs.length && (
        <ol>
          {route.legs.map((l, i) => {
            const at = time;
            time += l.seconds;
            if (!l.seconds) return null;
            return (
              <li key={i}>
                {clock(at)}–{clock(time)}{" "}
                {l.kind === "wait"
                  ? `在${l.from}候車`
                  : `${l.line}${l.from === l.to ? "" : `，${l.from} → ${l.to}`}`}
              </li>
            );
          })}
        </ol>
      )}
      <p>
        資料來源：
        <a
          href="https://tdx.transportdata.tw/"
          target="_blank"
          rel="noreferrer"
        >
          交通部運輸資料流通服務平臺
        </a>
        （桃園捷運，{updated}）、臺北捷運公司
      </p>
    </details>
  );
}
