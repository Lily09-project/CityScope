import { useMemo, useState } from "react";
import { features, type Needs } from "./recommendation.ts";
import {
  adjust,
  differences,
  factors,
  limits,
  type Snapshot,
  type Limit,
} from "./selection.ts";
type Props = {
  base: Snapshot;
  alt: Snapshot | null;
  focus: string;
  pick: (id: string) => void;
  preview: (n: Needs, label: string) => void;
  label: string;
  apply: () => void;
  restore: () => void;
  depth: number;
};
const format = (v: number | null) => (v === null ? "缺" : v.toFixed(2));
export function SelectionDiff({
  base,
  alt,
  focus,
  pick,
  preview,
  label,
  apply,
  restore,
  depth,
}: Props) {
  const [key, choose] = useState<Limit | number>(
    base.needs.minutes ? "minutes" : 1,
  );
  const [input, write] = useState("");
  const [error, warn] = useState("");
  const n = base.needs;
  const field = typeof key === "number" ? features[key] + "權重" : limits[key];
  const old = typeof key === "number" ? n.weights[key] : n[key];
  const diff = useMemo(
    () => (alt ? differences(base, alt) : null),
    [base, alt],
  );
  const selected = diff?.changes.find((x) => x.before.p.id === focus);
  return (
    <section className="recAsk recDiff" aria-label="方案比較">
      <h2>04　方案比較</h2>
      <small>
        同一批 {base.ids.length} 處 · {n.unit}
        {n.cost} · 圖書館 {base.versions.library} · 路網 {base.versions.walk} ·
        班表 {base.versions.transit}
      </small>
      <form
        className="recRow"
        onSubmit={(e) => {
          e.preventDefault();
          try {
            const next = adjust(n, key, Number(input));
            preview(next, field + " " + old + " → " + input);
            warn("");
          } catch (err) {
            warn((err as Error).message);
          }
        }}
      >
        <label>
          調整一項
          <select
            value={key}
            onChange={(e) => {
              const v = e.currentTarget.value;
              choose(v in limits ? (v as Limit) : Number(v));
              write("");
              warn("");
            }}
          >
            {Object.entries(limits).map(([id, v]) => (
              <option
                key={id}
                value={id}
                disabled={id === "minutes" && !n.minutes}
              >
                {v}
              </option>
            ))}
            {features.map((v, i) => (
              <option key={i} value={i}>
                {v}權重
              </option>
            ))}
          </select>
        </label>
        <label>
          新值（目前 {old}）
          <input
            type="number"
            min="0"
            step={typeof key === "number" ? "any" : 1}
            required
            autoComplete="off"
            value={input}
            onChange={(e) => {
              write(e.target.value);
              warn("");
            }}
          />
        </label>
        <button>預覽差異</button>
        {!!n.minutes && n.minutes <= 355 && (
          <button
            type="button"
            onClick={() => {
              warn("");
              preview(
                adjust(n, "minutes", n.minutes + 5),
                "通勤 " + n.minutes + " → " + (n.minutes + 5) + " 分鐘",
              );
            }}
          >
            通勤 +5 分鐘
          </button>
        )}
        {(alt || depth > 0) && (
          <button
            type="button"
            onClick={() => {
              warn("");
              write("");
              restore();
            }}
          >
            {alt ? "取消預覽" : "復原上次方案"}
          </button>
        )}
      </form>
      <small>
        每次只改一項。金額與距離上限 0
        表示不限。復原與比較記錄只留在此頁，修改報價或重新確認選址會清除記錄。
      </small>
      {error && <p role="alert">{error}</p>}
      {diff && alt && selected && (
        <>
          <p role="status">
            <strong>預覽 · {label}</strong>　符合{" "}
            {base.rows.filter((r) => r.score !== null).length} →{" "}
            {alt.rows.filter((r) => r.score !== null).length}{" "}
            處。地圖和候選清單仍為原方案。
          </p>
          <div className="recChanges">
            {(
              [
                ["新增", diff.added],
                ["移出", diff.removed],
                ["仍有缺項", diff.missing],
                ["排名變動", diff.moved],
              ] as const
            ).map(([title, items]) => (
              <details key={title} open={items.length > 0 && items.length < 6}>
                <summary>
                  {title} {items.length} 處
                </summary>
                <ChangeList items={items} pick={pick} />
              </details>
            ))}
          </div>
          <h3>
            {selected.before.p.name} · {selected.from ?? selected.before.status}{" "}
            → {selected.to ?? selected.after.status}
          </h3>
          <div
            className="recTable"
            tabIndex={0}
            role="region"
            aria-label="計分明細"
          >
            <table>
              <caption>原方案 → 預覽（顯示至小數兩位）</caption>
              <thead>
                <tr>
                  {["偏好", "原始分", "正規化權重 (%)", "貢獻分", "貢獻差"].map(
                    (name) => (
                      <th key={name}>{name}</th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {factors(n, alt.needs, selected.before, selected.after).map(
                  (f) => (
                    <tr key={f.name}>
                      <th scope="row">{f.name}</th>
                      {[f.values, f.weights, f.points].map((values, i) => (
                        <td key={i}>{values.map(format).join(" → ")}</td>
                      ))}
                      <td>{format(f.delta)}</td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
          <button
            onClick={() => {
              write("");
              warn("");
              apply();
            }}
          >
            同意並套用
          </button>
        </>
      )}
    </section>
  );
}
function ChangeList({
  items,
  pick,
}: {
  items: ReturnType<typeof differences>["changes"];
  pick: Props["pick"];
}) {
  const [all, show] = useState(false);
  return (
    <div className="recList">
      {items
        .slice(0, all ? items.length : 5)
        .map(({ before, after, from, to }) => (
          <button key={after.p.id} onClick={() => pick(after.p.id)}>
            <span>
              {after.p.name}　{from ?? before.status} → {to ?? after.status}
              <br />
              {[...after.fail, ...after.missing.map((x) => "缺 " + x)].join(
                " · ",
              )}
            </span>
          </button>
        ))}
      {items.length > 5 && (
        <button onClick={() => show(!all)}>{all ? "收起" : "查看全部"}</button>
      )}
    </div>
  );
}
