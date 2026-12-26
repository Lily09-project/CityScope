import { useState } from "react";
import { corridor, stations, cityOf } from "./corridor.ts";
import { dates } from "./transit.ts";
import { cities } from "./network.ts";
export function Corridor({ walk }: { walk: string }) {
  const [from, A] = useState(stations[0].id),
    [to, B] = useState(stations[3].id),
    [slot, setSlot] = useState(0),
    [busy, setBusy] = useState(false),
    [output, show] = useState("");
  const times = [8, 13, 18, 8, 23, 24, 26];
  async function run() {
    setBusy(true);
    show("正在核對城市分片…");
    try {
      const r = await corridor(
        from,
        to,
        dates[slot === 3 ? 1 : 0],
        times[slot] * 3600,
        walk,
        async (c) => {
          const res = await fetch("./metro-" + c + ".json", {
            signal: AbortSignal.timeout(8000),
          });
          if (!res.ok) throw Error();
          return res.json();
        },
      );
      show(
        typeof r === "string"
          ? r
          : "共 " +
              r.seconds +
              " 秒 · " +
              r.legs
                .map(
                  (l) =>
                    l.line +
                    " " +
                    l.from +
                    " → " +
                    l.to +
                    " " +
                    l.seconds +
                    " 秒",
                )
                .join(" ／ "),
      );
    } catch {
      show("缺少相符的城市資料，無法完整計算。請重試或改選臺北市內旅次。");
    } finally {
      setBusy(false);
    }
  }
  return (
    <details>
      <summary>雙北捷運走廊試算</summary>
      <p>
        歷史班表 ·
        臺北市與新北市板橋、頂溪站。只計選定出入口間時間，站內為估時，票價待確認。跨日沿用前一服務日。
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
            {stations.map((s) => (
              <option key={s.id} value={s.id}>
                {cities[cityOf(s.id)]} · {s.name}
              </option>
            ))}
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
              {dates[i === 3 ? 1 : 0]} · {h}:00
            </option>
          ))}
        </select>
      </label>
      <button disabled={busy} onClick={run}>
        核對走廊旅次
      </button>
      <p role="status">{output}</p>
    </details>
  );
}
