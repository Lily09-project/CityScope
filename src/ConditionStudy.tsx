import { useMemo, useState } from "react";
import { features } from "./recommendation.ts";
import type { Limit, Snapshot } from "./selection.ts";
import { at, study, weightTrials, type Study } from "./sensitivity.ts";
import { MiniChart } from "./MiniChart.tsx";

const titles: Record<Limit, string> = {
  minutes: "通勤時間",
  metro: "離捷運",
  park: "離公園",
  library: "離圖書館",
  budget: "預算",
};
const amount = (key: Limit, n: number) =>
  n.toLocaleString("zh-TW") +
  (key === "minutes" ? " 分" : key === "budget" ? " 元" : " 公尺");

function headline(list: Study[], count: number) {
  const now = `目前 ${count} 處符合。`;
  if (!list.some((s) => s.current && !s.issue))
    return now + "還沒有設定任何上限，可以先看設定後會剩幾處。";
  const worst = list.reduce((a, b) => (b.blocked > a.blocked ? b : a));
  if (!worst.next)
    return now + "沒有地點只差一項條件，單獨放寬任何一項都不會增加。";
  return `${now}最卡的是${titles[worst.key]}：有 ${worst.blocked} 處只差這一項，放寬到 ${amount(worst.key, worst.next)}就會開始增加。`;
}

// How each limit shapes the result, with the others left as they are.
export function ConditionStudy({
  base,
  preview,
}: {
  base: Snapshot;
  preview: (key: Limit, value: number) => void;
}) {
  const list = useMemo(() => study(base), [base]);
  const trials = useMemo(() => weightTrials(base), [base]);
  const [picked, choose] = useState<Limit>();
  const [spot, move] = useState<{
    base: Snapshot;
    key: Limit;
    value: number;
  }>();
  const usable = list.filter((s) => s.stops.length);
  const chosen =
    usable.find((s) => s.key === picked) ??
    usable.toSorted((a, b) => b.blocked - a.blocked)[0];
  const count = base.rows.filter((r) => r.score !== null).length;
  const leader = count ? base.rows[0] : undefined;
  const changed = trials.filter((t) => !t.same);
  return (
    <section className="recAsk study" aria-label="條件敏感度">
      <h2>05　條件敏感度</h2>
      <p>
        <strong>{headline(list, count)}</strong>
      </p>
      <div
        className="scroll"
        tabIndex={0}
        role="region"
        aria-label="各項條件的影響"
      >
        <table>
          <thead>
            <tr>
              <th scope="col">條件</th>
              <th scope="col">上限</th>
              <th scope="col">
                只差
                <wbr />
                這項
              </th>
              <th scope="col">放寬到</th>
              <th scope="col">
                首選
                <wbr />
                需要
              </th>
            </tr>
          </thead>
          <tbody>
            {list.map((s) => (
              <tr key={s.key}>
                <th scope="row">
                  {s.stops.length ? (
                    <button
                      aria-pressed={s === chosen}
                      onClick={() => choose(s.key)}
                    >
                      {titles[s.key]}
                    </button>
                  ) : (
                    titles[s.key]
                  )}
                </th>
                {s.issue ? (
                  <td colSpan={4}>{s.issue}</td>
                ) : (
                  <>
                    <td>{s.current ? amount(s.key, s.current) : "不限"}</td>
                    <td>{s.current ? s.blocked + " 處" : "—"}</td>
                    <td>{s.next ? amount(s.key, s.next) : "—"}</td>
                    <td>{s.leader ? amount(s.key, s.leader) : "—"}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <small>
        只差這項：其他條件都符合，只被這一項擋下。放寬到：開始多出地點的上限。首選需要：低於這個上限，目前的首選就不符合。
      </small>
      {chosen && (
        <Explore
          key={chosen.key}
          base={base}
          chosen={chosen}
          value={
            spot?.base === base && spot.key === chosen.key
              ? spot.value
              : undefined
          }
          move={(value) => move({ base, key: chosen.key, value })}
          leader={leader?.p.id}
          preview={preview}
        />
      )}
      {trials.length > 0 && (
        <>
          <h3>偏好權重</h3>
          <p>
            {changed.length
              ? `各項權重分別增減 5 個百分點，${trials.length} 種情況中有 ${changed.length} 種會換首選：${changed
                  .map(
                    (t) =>
                      `${features[t.axis]} ${t.step > 0 ? "+5" : "−5"} 換成 ${t.first.p.name}`,
                  )
                  .join("、")}。`
              : `各項權重分別增減 5 個百分點，${trials.length} 種情況的首選都還是 ${leader!.p.name}。`}
          </p>
        </>
      )}
      <small>
        每次只動一項，其他條件不變。缺資料的地點不會因為放寬而列入。
      </small>
    </section>
  );
}

function Explore({
  base,
  chosen,
  value,
  move,
  leader,
  preview,
}: {
  base: Snapshot;
  chosen: Study;
  value: number | undefined;
  move: (value: number) => void;
  leader: string | undefined;
  preview: (key: Limit, value: number) => void;
}) {
  const { key, stops, needs, current } = chosen;
  const spot = value ?? (current || stops[stops.length - 1]);
  const result = useMemo(() => at(base, key, spot), [base, key, spot]);
  const from = Math.min(...stops),
    to = Math.max(...stops);
  const edge = (to - from) * 0.05 || Math.max(1, to * 0.1);
  const x: [number, number] = [
    Math.max(0, Math.floor(from - edge)),
    Math.ceil(to + edge),
  ];
  // One step up at every limit that lets another place in.
  const steps: [number, number][] = [[x[0], 0]];
  needs.forEach((v, i) => steps.push([v, i], [v, i + 1]));
  steps.push([x[1], needs.length]);
  const now = current ? needs.filter((v) => v <= current).length : null;
  const nearest = (n: number) =>
    stops.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a));
  return (
    <>
      <h3>{titles[key]}上限與符合處數</h3>
      <MiniChart
        label={`${titles[key]}上限由 ${amount(key, x[0])}到 ${amount(key, x[1])}時的符合處數`}
        x={x}
        y={[0, Math.max(2, needs.length + (needs.length % 2))]}
        xText={(n) => amount(key, n)}
        yText={(n) => n + " 處"}
        current={current || undefined}
        pick={(n) => move(nearest(n))}
        marker={{ x: spot, values: [result.count] }}
        lines={[{ name: "符合處數", color: "var(--place0)", points: steps }]}
      />
      <label>
        試試{titles[key]}上限
        <input
          type="range"
          min={0}
          max={stops.length - 1}
          value={stops.indexOf(spot)}
          aria-valuetext={amount(key, spot)}
          onChange={(e) => move(stops[+e.target.value])}
        />
      </label>
      <p role="status" className="studyTry">
        <strong>{amount(key, spot)}</strong>
        <span>
          {result.count} 處符合
          {now !== null && spot !== current
            ? `（${result.count >= now ? "多" : "少"} ${Math.abs(result.count - now)} 處）`
            : ""}
        </span>
        {result.top && (
          <span>
            首選 {result.top.p.name}
            {leader && leader !== result.top.p.id ? "（與目前不同）" : ""}
          </span>
        )}
      </p>
      {spot !== current && (
        <button onClick={() => preview(key, spot)}>在 04 預覽這個上限</button>
      )}
      {!!current && <small>虛線是目前的上限。</small>}
    </>
  );
}
