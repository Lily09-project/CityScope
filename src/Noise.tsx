import { useEffect, useState } from "react";
import type { Details } from "./model.ts";
import { SideBySide } from "./SideBySide.tsx";
import { noiseKinds, noiseRows, closestNoise } from "./noiseData.ts";

export default function Noise({ list }: { list: Details[] }) {
  const [rows, setRows] = useState<ReturnType<typeof noiseRows>>(),
    [retry, setRetry] = useState(0),
    [failed, setFailed] = useState(false),
    [kind, setKind] = useState<(typeof noiseKinds)[number]>(noiseKinds[0]);
  useEffect(() => {
    const abort = new AbortController();
    setFailed(false);
    fetch("./noise.json", {
      signal: AbortSignal.any([abort.signal, AbortSignal.timeout(15000)]),
    })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(noiseRows)
      .then((r) => {
        if (!abort.signal.aborted) setRows(r);
      })
      .catch(() => {
        if (!abort.signal.aborted) setFailed(true);
      });
    return () => abort.abort();
  }, [retry]);
  const nearest = list.map((detail) =>
    rows ? closestNoise(rows, detail, kind) : undefined,
  );
  return (
    <section aria-label="環境音量">
      <div className="costHead">
        <h2>環境音量</h2>
        <select
          aria-label="測點性質"
          value={kind}
          onChange={(e) => setKind(e.target.value as typeof kind)}
        >
          {noiseKinds.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </div>
      <p>臺北市 · 115 年第 2 季 · dB(A)</p>
      {failed ? (
        <button onClick={() => setRetry(retry + 1)}>重新載入音量季報</button>
      ) : (
        <>
          {!rows && (
            <p role="status" className="unseen">
              正在讀取音量季報…
            </p>
          )}
          <SideBySide
            label="最近測站的音量"
            corner="dB(A)"
            heads={list.map(({ area }) => area ?? "範圍外")}
            rows={[
              [
                "最近測站",
                nearest.map((n) =>
                  n ? (
                    <>
                      {n.name}
                      <small>約 {n.metres.toLocaleString()} m</small>
                    </>
                  ) : rows ? (
                    "此地點未涵蓋"
                  ) : (
                    "…"
                  ),
                ),
              ],
              ...["日間", "晚間", "夜間"].map((time, j): [string, string[]] => [
                time,
                nearest.map((n) =>
                  n ? n.levels[j].toFixed(2) : rows ? "—" : "…",
                ),
              ]),
            ]}
          />
        </>
      )}
      <small>
        各列顯示最近同類測站的季報音量。與測點距離越遠，周邊條件差異可能越大。無法推算住宅室內音量。
      </small>
      <p>
        臺北市政府環境保護局 ·{" "}
        <a href="https://www.tldep.gov.taipei/Public/DownLoad/Noise_Report.aspx">
          環境音量季報
        </a>{" "}
        ·{" "}
        <a href="https://data.taipei/dataset/detail?id=e2f4ebf5-bffa-40af-8056-383893721731">
          測站位置
        </a>
      </p>
    </section>
  );
}
