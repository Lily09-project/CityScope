import { useState } from "react";
import { amount, cost, example, type Home, type Ride } from "./budget.ts";
import { CostCompare } from "./CostCompare.tsx";
import "./living.css";
const money = (n: number) => n.toLocaleString("zh-TW");
const duration = (s: number) =>
  Math.floor(s / 3600) +
  " 時 " +
  Math.floor((s % 3600) / 60) +
  " 分 " +
  (s % 60) +
  " 秒";
// Times are kept in seconds and typed in minutes.
const toMinutes = (seconds: string) => {
  const n = amount(seconds, 86400);
  return n === null ? seconds.replace(/^!/, "") : String(+(n / 60).toFixed(2));
};
const toSeconds = (text: string) => {
  const n = amount(text, 1440);
  return text === ""
    ? ""
    : n === null
      ? "!" + text
      : String(Math.round(n * 60));
};
function Minutes({
  label,
  seconds,
  change,
}: {
  label: string;
  seconds: string;
  change: (s: string) => void;
}) {
  const [text, write] = useState("");
  const wrong = seconds !== "" && amount(seconds, 86400) === null;
  return (
    <label>
      {label}
      <input
        autoComplete="off"
        inputMode="decimal"
        value={toSeconds(text) === seconds ? text : toMinutes(seconds)}
        onChange={(e) => {
          write(e.target.value);
          change(toSeconds(e.target.value));
        }}
        placeholder="未提供"
        aria-invalid={wrong}
      />
      {wrong && <small>請輸入 0～1440 的數字</small>}
    </label>
  );
}
export function Costs({
  names,
  initial,
  targets,
}: {
  names: string[];
  initial: Home[];
  targets: string[];
}) {
  const [homes, set] = useState(initial),
    [budget, limit] = useState(""),
    [demo, show] = useState(false);
  const [draft, keep] = useState<{ homes: Home[]; budget: string }>();
  const sums = homes.map(cost),
    cap = amount(budget);
  const reset = () => {
    set(draft?.homes ?? initial);
    limit(draft?.budget ?? "");
    keep(undefined);
    show(false);
  };
  const field = (
    label: string,
    value: string,
    change: (s: string) => void,
    max = 10000000,
  ) => (
    <label>
      {label}
      <input
        autoComplete="off"
        inputMode="decimal"
        value={value}
        onChange={(e) => change(e.target.value)}
        placeholder="未提供"
        aria-invalid={value !== "" && amount(value, max) === null}
      />
      {value !== "" && amount(value, max) === null && (
        <small>請輸入 0～{max} 的數字</small>
      )}
    </label>
  );
  return (
    <section className="costs">
      <div className="costHead">
        <div>
          <h2>每月居住成本</h2>
          <p>新臺幣 · 個人試算只留在此頁，修改通勤條件或離開會清除。</p>
        </div>
        <button
          onClick={() => {
            if (!demo) keep({ homes, budget });
            set(example);
            limit("24200");
            show(true);
          }}
        >
          載入雙地範例
        </button>
        <button onClick={reset}>{demo ? "回到已選地點" : "清空試算"}</button>
      </div>
      <div className="budget">
        {field("月預算（選填）", budget, limit)}
        <small>
          房租或房貸月付加未含固定費、月票和自付車費。共乘、轉乘及接送請只計費一次。
        </small>
      </div>
      <div className="costGrid">
        {homes.map((h, i) => {
          const update = (patch: Partial<Home>) =>
            set(homes.map((v, k) => (i === k ? { ...v, ...patch } : v)));
          const s = sums[i],
            a = sums[0];
          return (
            <article key={i}>
              <h3>
                {String.fromCharCode(65 + i)}　{demo ? "試算範例" : names[i]}
              </h3>
              <div className="total" role="status">
                <b>
                  {s.incomplete ? "已知小計 " : ""}
                  {money(s.cash)} 元
                </b>
                <span>
                  {s.uncertain
                    ? "通勤待確認"
                    : s.incomplete
                      ? "金額未齊"
                      : cap !== null
                        ? cap >= s.cash
                          ? "預算內"
                          : "超出 " + money(s.cash - cap) + " 元"
                        : "每月支出"}
                </span>
                <div>
                  {s.timeMissing ? "已知時間 " : "通勤 "}
                  {duration(s.seconds)}
                </div>
                {i > 0 && ![s, a].some((v) => v.incomplete || v.uncertain) && (
                  <div>
                    較 A{" "}
                    {s.cash === a.cash
                      ? "相同"
                      : (s.cash > a.cash ? "多 " : "少 ") +
                        money(Math.abs(s.cash - a.cash)) +
                        " 元"}
                    {!s.timeMissing &&
                      !a.timeMissing &&
                      s.seconds !== a.seconds &&
                      " · " +
                        (s.seconds > a.seconds ? "多 " : "省 ") +
                        duration(Math.abs(s.seconds - a.seconds))}
                  </div>
                )}
              </div>
              <div className="costFields">
                {field("住房月付", h.housing, (housing) => update({ housing }))}
                {field("其他固定費", h.fixed, (fixed) => update({ fixed }))}
                {field("月票費", h.ticket, (ticket) => update({ ticket }))}
              </div>
              {h.rides.map((r, j) => {
                const change = (patch: Partial<Ride>) =>
                  update({
                    rides: h.rides.map((v, k) =>
                      j === k ? { ...v, ...patch } : v,
                    ),
                  });
                const paired = r.unit === "monthly";
                return (
                  <fieldset key={j}>
                    <legend>{demo ? "通勤" : targets[j]}</legend>
                    <label>
                      計算方式
                      <select
                        value={r.unit}
                        onChange={(e) =>
                          change({
                            unit: e.target.value as Ride["unit"],
                            frequency: "",
                          })
                        }
                      >
                        <option value="monthly">每月往返日數</option>
                        <option value="weekly">每週單程 × 52 ÷ 12</option>
                        <option value="single">每月單程趟數</option>
                      </select>
                    </label>
                    <div className="costFields">
                      {field(
                        paired ? "日數" : "趟數",
                        r.frequency,
                        (frequency) => change({ frequency }),
                        paired ? 31 : 366,
                      )}
                      <Minutes
                        label="去程分鐘"
                        seconds={r.seconds}
                        change={(seconds) => change({ seconds })}
                      />
                      {paired && (
                        <Minutes
                          label="回程分鐘"
                          seconds={r.returnSeconds}
                          change={(returnSeconds) => change({ returnSeconds })}
                        />
                      )}
                      {!r.pass &&
                        field("去程票價", r.out, (out) => change({ out }))}
                      {paired &&
                        !r.pass &&
                        field("回程票價", r.back, (back) => change({ back }))}
                    </div>
                    <label>
                      <input
                        type="checkbox"
                        checked={r.pass}
                        onChange={(e) => change({ pass: e.target.checked })}
                      />{" "}
                      月票已全額涵蓋
                    </label>
                    {i === 0 && homes.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          set(
                            homes.map((v) => ({
                              ...v,
                              rides: v.rides.map((x, k) =>
                                k === j
                                  ? {
                                      ...x,
                                      unit: r.unit,
                                      frequency: r.frequency,
                                    }
                                  : x,
                              ),
                            })),
                          )
                        }
                      >
                        次數套用到其他地點
                      </button>
                    )}
                    {r.uncertain && (
                      <small>路線缺資料或僅有估時，請另行核對。</small>
                    )}
                  </fieldset>
                );
              })}
            </article>
          );
        })}
      </div>
      <CostCompare
        homes={homes}
        names={homes.map((_, i) => (demo ? "試算範例" : names[i]))}
        targets={demo ? ["通勤"] : targets}
      />
    </section>
  );
}
