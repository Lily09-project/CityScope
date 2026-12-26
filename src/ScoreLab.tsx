import { useState } from "react";
import { labels, scenarios, compare, tied, type Score } from "./model.ts";
import { palette } from "./palette.ts";
import "./score.css";

const letter = (i: number) => "ABCD"[i];
const pct = (w: number) => Number((100 * w).toFixed(3)) + "%";
const short = (s: Score) => (s === null ? "—" : s.toFixed(2));
const polar = (j: number, n: number, value: number) => {
  const a = (2 * Math.PI * j) / n;
  return [155 + Math.sin(a) * value, 145 - Math.cos(a) * value];
};
export function ScoreLab({
  rows,
  ids,
  weights,
  apply,
}: {
  rows: Score[][];
  ids: number[];
  weights: number[];
  apply: (w: number[]) => void;
}) {
  const [axis, setAxis] = useState(1);
  const result = compare(rows, weights);
  const enabled = weights.flatMap((w, i) => (w ? [i] : []));
  const axes = enabled.filter((i) => result.normalized[i]);
  const trials = scenarios(rows, weights);
  const valid = trials.filter((t) => t.order.length);
  const counts = [
    "名次維持",
    "首名翻轉",
    "名次變動",
    "同分",
    "失去資格",
    "不可行",
  ].map((s) => trials.filter((t) => t.status === s).length);
  const names = ids.map(letter);
  const selected = enabled.includes(axis) ? axis : enabled[0];
  const [minus, plus] = trials.filter((t) => t.axis === selected);
  const trend = [minus?.result, result, plus?.result];
  const range = trend.flatMap((r) => (r?.valid ? r.totals.map((t) => t!) : []));
  const floor = Math.max(0, Math.floor(Math.min(...range, 100)) - 1);
  const ceiling = Math.min(100, Math.ceil(Math.max(...range, 0)) + 1);
  const y = (v: number) => 116 - ((v - floor) * 100) / (ceiling - floor);
  const sum = weights.reduce((a, b) => a + b, 0);
  return (
    <section className="lab">
      {enabled.map((i) => {
        const missing = rows.flatMap((r, j) =>
          r[i] === null ? [names[j]] : [],
        );
        return missing.length ? (
          <p className="note" key={i}>
            {labels[i]} 缺值（{missing.join("、")}），移除原占{" "}
            {pct(weights[i] / sum)} 的權重，{names.join("、")} 共同重算。
          </p>
        ) : null;
      })}
      {axes.length === 1 && rows.length >= 2 && (
        <p>
          僅有一項共同指標，暫停綜合排名。{labels[axes[0]]} 單項排序（高至低）
          {"　"}
          {rows
            .map((r, i) => ({ id: names[i], score: r[axes[0]]! }))
            .sort((a, b) => b.score - a.score)
            .map((v) => v.id + " " + short(v.score))
            .join("、")}
        </p>
      )}
      {result.valid && (
        <details>
          <summary>展開未四捨五入的分數</summary>
          {result.totals.map((t, i) => (
            <p key={i}>
              {names[i]}　{t}
            </p>
          ))}
        </details>
      )}
      {!trials.length ? null : (
        <>
          <h3>偏好試算</h3>
          <p className="note" role="status">
            {valid.length
              ? "名次維持 " +
                counts[0] +
                " / " +
                valid.length +
                "（" +
                pct(counts[0] / valid.length) +
                "）"
              : "沒有可排名情境"}{" "}
            · 首名翻轉 {counts[1]} · 其他名次變動 {counts[2]} · 同分 {counts[3]}
            <br />
            未列入分母　失去資格 {counts[4]} · 不可行 {counts[5]}
          </p>
          <small>
            各項原始占比增減 5
            個百分點，其餘依比例調整。每次重算共同覆蓋率，確認套用才會更新偏好。
          </small>
          <details className="trials">
            <summary>查看 {trials.length} 種情境與套用偏好</summary>
            {trials.map(
              ({ axis, step, result: r, status, order, weights: w }) => (
                <div className="scenario" key={axis + "_" + step}>
                  <div>
                    <b>
                      {labels[axis]} {step > 0 ? "+5" : "−5"}
                    </b>{" "}
                    · {status}
                    {w.some(Boolean) && (
                      <small>
                        共同覆蓋 {pct(r.coverage)}
                        {"　"}
                        {order
                          .map(
                            ({ i, gap }, j) =>
                              (j
                                ? tied(gap - order[j - 1].gap)
                                  ? " ＝ "
                                  : " ＞ "
                                : "") +
                              names[i] +
                              " " +
                              short(r.totals[i]),
                          )
                          .join("")}
                      </small>
                    )}
                  </div>
                  {!!order.length && (
                    <button
                      onClick={() => {
                        if (
                          window.confirm(
                            "套用這組試算權重？\n" +
                              enabled
                                .map((k) => labels[k] + " " + pct(w[k] / 100))
                                .join("、"),
                          )
                        )
                          apply(w);
                      }}
                    >
                      套用
                    </button>
                  )}
                </div>
              ),
            )}
          </details>
          <details className="charts">
            <summary>圖表與分數表</summary>
            <p>
              {names.map((n, i) => (
                <strong key={n}>
                  <span style={{ color: palette[ids[i]] }}>●</span> {n}
                  {"　"}
                </strong>
              ))}
            </p>
            <h4>加權貢獻（0～100 分）</h4>
            {axes.map((i) => (
              <div key={i}>
                {labels[i]} · {pct(result.normalized[i])}
                {rows.map((_, j) => (
                  <div className="contrib" key={j}>
                    {names[j]}
                    <div>
                      <i
                        style={{
                          background: palette[ids[j]],
                          width: result.contributions[j][i] + "%",
                        }}
                      />
                    </div>
                    {short(result.contributions[j][i])}
                  </div>
                ))}
              </div>
            ))}
            {axes.length >= 3 ? (
              <>
                <h4>共同指標雷達圖（中心 0，外圈 100）</h4>
                <svg
                  role="img"
                  aria-label="各地標準分數，每圈 25 分，下表列出各軸數值"
                  viewBox="-8 0 326 290"
                >
                  {[25, 50, 75, 100].map((n) => (
                    <polygon
                      key={n}
                      points={axes
                        .map((_, j) => polar(j, axes.length, n))
                        .join(" ")}
                      fill="none"
                      stroke="#c2ceda"
                    />
                  ))}
                  {axes.map((i, j) => {
                    const [x, y] = polar(j, axes.length, 122);
                    return (
                      <text key={i} x={x} y={y} textAnchor="middle">
                        {labels[i]}
                      </text>
                    );
                  })}
                  {rows.map((r, j) => (
                    <polygon
                      key={j}
                      points={axes
                        .map((i, k) => polar(k, axes.length, r[i]!))
                        .join(" ")}
                      stroke={palette[ids[j]]}
                      fill={palette[ids[j]]}
                      fillOpacity=".06"
                      strokeDasharray={j ? j * 3 + " 2" : undefined}
                      strokeWidth="2"
                    />
                  ))}
                </svg>
              </>
            ) : (
              <small>雷達圖需三項共同指標。</small>
            )}
            <div className="scroll" tabIndex={0}>
              <table>
                <caption>標準分數（0～100）</caption>
                <thead>
                  <tr>
                    <th>項目</th>
                    {names.map((n) => (
                      <th key={n}>{n}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {axes.map((i) => (
                    <tr key={i}>
                      <th>{labels[i]}</th>
                      {rows.map((r, j) => (
                        <td key={j}>{short(r[i])}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <h4>權重與總分趨勢（縱軸自動縮放）</h4>
            <label>
              試算項目{" "}
              <select
                value={selected}
                onChange={(e) => setAxis(+e.target.value)}
              >
                {enabled.map((i) => (
                  <option key={i} value={i}>
                    {labels[i]}
                  </option>
                ))}
              </select>
            </label>
            <svg
              role="img"
              aria-label="增減 5 個百分點後的各地總分，下表列出數值"
              viewBox="0 0 310 150"
            >
              {[floor, (floor + ceiling) / 2, ceiling].map((n) => (
                <g key={n}>
                  <text x="4" y={y(n) + 4}>
                    {n}
                  </text>
                  <path d={"M36 " + y(n) + "h260"} stroke="#c2ceda" />
                </g>
              ))}
              {["−5", "原始", "+5"].map((n, i) => (
                <text key={i} x={46 + 120 * i} y={138} textAnchor="middle">
                  {n}
                </text>
              ))}
              {rows.map((_, j) => (
                <g key={j} fill={palette[ids[j]]}>
                  <polyline
                    points={trend
                      .flatMap((t, k) =>
                        t.valid ? [[46 + 120 * k, y(t.totals[j]!)]] : [],
                      )
                      .join(" ")}
                    fill="none"
                    stroke={palette[ids[j]]}
                    strokeWidth="2"
                    strokeDasharray={j ? j * 3 + " 2" : undefined}
                  />
                  {trend.map(
                    (t, k) =>
                      t.valid && (
                        <circle
                          key={k}
                          cx={46 + 120 * k}
                          cy={y(t.totals[j]!)}
                          r="3"
                        />
                      ),
                  )}
                </g>
              ))}
            </svg>
            <div className="scroll" tabIndex={0}>
              <table>
                <caption>總分（— 表示無法排名）</caption>
                <thead>
                  <tr>
                    <th>地點</th>
                    <th>−5</th>
                    <th>原始</th>
                    <th>+5</th>
                  </tr>
                </thead>
                <tbody>
                  {names.map((n, j) => (
                    <tr key={n}>
                      <th>{n}</th>
                      {trend.map((t, k) => (
                        <td key={k}>{short(t.totals[j])}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </section>
  );
}
