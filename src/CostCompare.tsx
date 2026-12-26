import { useState } from "react";
import { cost, type Home, type Ride } from "./budget.ts";
import {
  byFrequency,
  byHourValue,
  comparable,
  most,
  standing,
} from "./costCompare.ts";
import { MiniChart } from "./MiniChart.tsx";

const money = (n: number) => Math.round(n).toLocaleString("zh-TW");
const about = (n: number) => (Number.isInteger(n) ? " " : "約 ") + money(n);
const letter = (i: number) => "ABCD"[i];
const letters = (list: number[]) => list.map(letter).join("、");
const hours = (s: number) => {
  const minutes = Math.round(Math.abs(s) / 60);
  return [
    minutes >= 60 ? Math.floor(minutes / 60) + " 小時" : "",
    minutes % 60 || !minutes ? (minutes % 60) + " 分" : "",
  ]
    .filter(Boolean)
    .join(" ");
};
const units: Record<Ride["unit"], [string, string]> = {
  monthly: ["每月往返", "日"],
  weekly: ["每週單程", "趟"],
  single: ["每月單程", "趟"],
};
const dashes = [undefined, "7 3", "3 3", "10 3 2 3"];

export function CostCompare({
  homes,
  names,
  targets,
}: {
  homes: Home[];
  names: string[];
  targets: string[];
}) {
  const [ride, choose] = useState(0),
    [trips, move] = useState<number>();
  const sums = homes.map(cost);
  const rank = standing(sums);
  if (homes.length < 2) return null;
  const left = sums.flatMap((s, i) =>
    comparable(s)
      ? []
      : [letter(i) + (s.uncertain ? " 的通勤待確認" : " 的金額未齊")],
  );
  if (!rank)
    return (
      <section className="costCompare" aria-label="並排比較">
        <h3>並排比較</h3>
        <p>
          填好至少兩處的月付、票價與次數，就能比較總成本，並看出結論在什麼情況下會改變。
          {left.length > 0 && "目前 " + left.join("、") + "。"}
        </p>
      </section>
    );
  const known = rank.order.toSorted((a, b) => a - b);
  const row = (title: string, read: (i: number) => string) => (
    <tr>
      <th scope="row">{title}</th>
      {known.map((i) => (
        <td key={i}>{read(i)}</td>
      ))}
    </tr>
  );
  const target = Math.min(ride, targets.length - 1);
  const sweep = byFrequency(homes, target);
  const value = byHourValue(sums);
  const now = Math.round(Number(homes[known[0]].rides[target]?.frequency));
  const at = Math.min(trips ?? now, sweep ? most[sweep.unit] : now);
  const flat = sweep?.totals.flat() ?? [];
  const pad = (Math.max(...flat) - Math.min(...flat)) * 0.08 || 500;
  const place = (i: number) => rank.rows.find((r) => r.i === i)!;
  return (
    <section className="costCompare" aria-label="並排比較">
      <h3>並排比較</h3>
      <ul className="costLead">
        <li>
          <strong>
            {letter(rank.base)} 每月最低，{money(sums[rank.base].cash)} 元。
          </strong>
          {rank.room > 0
            ? ` 再多 ${money(rank.room)} 元就和 ${letter(rank.order[1])} 一樣。`
            : ` ${letter(rank.order[1])} 的金額相同。`}
        </li>
        {rank.rows.slice(1).map(({ i, extra, saved, perHour }) => (
          <li key={i}>
            {letter(i)} {extra ? "多 " + money(extra) + " 元" : "金額相同"}
            {saved === null
              ? "，通勤時間未齊。"
              : saved > 0
                ? `，每月少花 ${hours(saved)}通勤${extra ? `，等於每省 1 小時付${about(perHour!)} 元` : ""}。`
                : saved < 0
                  ? `，每月還多花 ${hours(saved)}通勤。`
                  : "，通勤時間相同。"}
          </li>
        ))}
      </ul>
      {left.length > 0 && <p>{left.join("、")}，沒有列入比較。</p>}
      <div
        className="scroll"
        tabIndex={0}
        role="region"
        aria-label="每月成本明細"
      >
        <table className="costTable">
          <thead>
            <tr>
              <th scope="col">每月</th>
              {known.map((i) => (
                <th scope="col" key={i}>
                  {letter(i)}
                  <small>{names[i]}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {row("住房月付", (i) => money(+homes[i].housing))}
            {row("其他固定費", (i) => money(+homes[i].fixed))}
            {row("月票", (i) => money(+homes[i].ticket))}
            {row("車資", (i) => money(sums[i].fares))}
            {row("合計", (i) => money(sums[i].cash))}
            {row("比最低多", (i) => money(place(i).extra))}
            {row("通勤時間", (i) =>
              sums[i].timeMissing ? "未齊" : hours(sums[i].seconds),
            )}
          </tbody>
        </table>
      </div>
      <h3>條件變了，結論會不會變</h3>
      <h4>通勤次數</h4>
      {targets.length > 1 && (
        <label>
          目的地
          <select value={target} onChange={(e) => choose(+e.target.value)}>
            {targets.map((t, i) => (
              <option key={i} value={i}>
                {t}
              </option>
            ))}
          </select>
        </label>
      )}
      {!sweep ? (
        <p>各地的計算方式不同，或票價未齊，無法一起調整次數。</p>
      ) : (
        <>
          <p>
            {sweep.ranges.length === 1
              ? `${units[sweep.unit][0]} 0～${most[sweep.unit]} ${units[sweep.unit][1]}，都是 ${letters(sweep.ranges[0].best)} 最低。`
              : units[sweep.unit][0] +
                " " +
                sweep.ranges
                  .map(
                    (r) =>
                      (r.from === r.to ? r.from : r.from + "～" + r.to) +
                      ` ${units[sweep.unit][1]}：${letters(r.best)} ${r.best.length > 1 ? "同為最低" : "最低"}`,
                  )
                  .join("；") +
                "。"}
          </p>
          <MiniChart
            label={`${units[sweep.unit][0]}次數與每月總成本，縱軸未從 0 開始`}
            x={[0, most[sweep.unit]]}
            y={[Math.min(...flat) - pad, Math.max(...flat) + pad]}
            xText={(n) => n + " " + units[sweep.unit][1]}
            yText={money}
            pick={(n) => move(Math.round(n))}
            marker={{ x: at, values: sweep.totals[at] ?? sweep.totals[0] }}
            lines={sweep.members.map((i, k) => ({
              name: letter(i),
              color: `var(--place${i})`,
              dash: dashes[i],
              points: sweep.totals.map((t, n) => [n, t[k]]),
            }))}
          />
          <label>
            試試{units[sweep.unit][0]}次數
            <input
              type="range"
              min={0}
              max={most[sweep.unit]}
              value={at}
              aria-valuetext={at + " " + units[sweep.unit][1]}
              onChange={(e) => move(+e.target.value)}
            />
          </label>
          <p role="status" className="costTry">
            <span>
              {at} {units[sweep.unit][1]}
            </span>
            {sweep.members.map((i, k) => (
              <span key={i}>
                <span
                  className="miniKey"
                  style={{ background: `var(--place${i})` }}
                />
                {letter(i)} {money((sweep.totals[at] ?? sweep.totals[0])[k])} 元
              </span>
            ))}
          </p>
          <small>各地套用相同次數，其他金額不變。縱軸未從 0 開始。</small>
        </>
      )}
      <h4>通勤時間值多少錢</h4>
      {!value ? (
        <p>通勤時間未齊，無法換算。</p>
      ) : (
        <>
          <p>
            {value.steps.length === 1
              ? `不論 1 小時值多少，都是 ${letter(value.steps[0].best)} 最划算。`
              : "通勤 1 小時對你值" +
                value.steps
                  .map((s, i) => {
                    const end = value.steps[i + 1]?.from;
                    return (
                      (!i
                        ? `${about(end!)} 元以下`
                        : end === undefined
                          ? `${about(s.from).trim()} 元以上`
                          : `${about(s.from).trim()}～${money(end)} 元`) +
                      `，選 ${letter(s.best)}`
                    );
                  })
                  .join("；") +
                "。"}
            {value.never.length > 0 &&
              value.steps.length > 1 &&
              `${letters(value.never)} 在任何情況下都不是最划算。`}
          </p>
          <small>
            把每月通勤時間乘上你認為 1 小時值得的金額，加到總成本後再比較。
          </small>
        </>
      )}
    </section>
  );
}
