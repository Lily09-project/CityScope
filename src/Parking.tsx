import { stamp } from "./stamp.ts";
import { useEffect, useState, useRef } from "react";
import type { Details } from "./model.ts";
import { loadSpaces, spaces, type Garage, type Live } from "./parking.ts";

export default function Parking({ list }: { list: Details[] }) {
  const [data, set] = useState<{ rows: Garage[]; updated: string }>(),
    [failed, fail] = useState(false),
    [retry, again] = useState(0);
  const [live, show] = useState<Live>(),
    [status, message] = useState(""),
    [now, clock] = useState(Date.now);
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    const a = new AbortController();
    fail(false);
    fetch("./parking.json", {
      signal: AbortSignal.any([a.signal, AbortSignal.timeout(12000)]),
    })
      .then((r) => r.json())
      .then((v) => {
        if (
          !Array.isArray(v.rows) ||
          !v.rows.length ||
          !v.rows.every(
            (g: Garage) =>
              Array.isArray(g) &&
              typeof g[0] === "string" &&
              typeof g[1] === "string" &&
              g.slice(2, 5).every(Number.isFinite) &&
              typeof g[5] === "boolean",
          )
        )
          throw Error();
        if (!a.signal.aborted) set(v);
      })
      .catch(() => {
        if (!a.signal.aborted) fail(true);
      });
    return () => {
      a.abort();
      request.current?.abort();
    };
  }, [retry]);
  useEffect(() => {
    if (!live) return;
    const refresh = () => clock(Date.now());
    const id = setTimeout(
      refresh,
      Math.max(0, live.stamp + 600001 - Date.now()),
    );
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(id);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [live]);
  async function load() {
    request.current?.abort();
    const a = new AbortController();
    request.current = a;
    show(undefined);
    message("查詢中");
    try {
      const result = await loadSpaces(
        AbortSignal.any([a.signal, AbortSignal.timeout(12000)]),
      );
      if (!a.signal.aborted) {
        const time = Date.now();
        clock(time);
        if (time < result.stamp || time - result.stamp > 600000) throw Error();
        show(result);
        message("");
      }
    } catch {
      if (!a.signal.aborted)
        message("車位資料過期或暫時無法取得，僅列靜態容量。");
    }
  }
  return (
    <section className="parking">
      <div className="costHead">
        <h2>臺北市路外停車</h2>
        {data && (
          <button type="button" onClick={load} disabled={status === "查詢中"}>
            查詢剩餘車位
          </button>
        )}
      </div>
      <small>
        直線 1 公里內最近三處小型車停車場。手動查詢全市資料，不傳選點。超過 10
        分鐘隱藏剩餘數。
      </small>
      {failed && (
        <button onClick={() => again((x) => x + 1)}>重新載入停車名錄</button>
      )}
      <div role="status">
        {status}
        {live &&
          (now - live.stamp > 600000
            ? "即時資料已過期，請重新查詢。"
            : "車位更新於 " +
              new Date(live.stamp).toLocaleString("zh-TW", {
                timeZone: "Asia/Taipei",
              }) +
              "（臺灣時間）")}
      </div>
      {data && (
        <div className="costGrid">
          {list.map(({ p }) => {
            const near = data.rows
              .map((g) => ({
                g,
                d: Math.hypot(p.xy[0] - g[2], p.xy[1] - g[3]),
              }))
              .filter((x) => x.d <= 1000)
              .sort((a, b) => a.d - b.d)
              .slice(0, 3);
            return (
              <article key={p.id}>
                <strong>{p.name}</strong>
                {!near.length && <p>此範圍內無北市名錄紀錄</p>}
                {near.map(({ g, d }) => (
                  <p key={g[0]}>
                    {g[1]} · {Math.round(d)} m<br />
                    容量 {g[4]} 格{"　"}
                    {!g[5] ? (
                      "僅靜態"
                    ) : (
                      <b>剩餘 {spaces(g, live, now) ?? "未提供"}</b>
                    )}
                  </p>
                ))}
              </article>
            );
          })}
        </div>
      )}
      <small>
        <a href="https://data.gov.tw/dataset/128435">臺北市停車場資訊</a> ·
        政府資料開放授權條款第 1 版 · 名錄 {stamp(data?.updated)}
      </small>
    </section>
  );
}
