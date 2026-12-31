import { useState } from "react";
import type { Details, Place } from "./model.ts";
import { budget, judge, fields, csv, restore, type Field } from "./board.ts";
import { notes, notebookKey, type Note } from "./plans.ts";
import "./board.css";
const keys = Object.keys(fields) as Field[];
export function Rating({
  data,
  change,
}: {
  data: Note;
  change: (n: Note) => void;
}) {
  return (
    <details className="rating">
      <summary>租金、評分與約看</summary>
      {(["rent", "trip", "fare"] as const).map((k) => (
        <label key={k}>
          {fields[k]}
          {k === "trip" ? "（單程）" : "（元／月）"}
          <input
            type="text"
            maxLength={8}
            inputMode="numeric"
            value={data[k] ?? ""}
            onChange={(e) => {
              if (/^\d*$/.test(e.target.value)) change({ [k]: e.target.value });
            }}
          />
        </label>
      ))}
      {(["light", "quiet", "room"] as const).map((k) => (
        <label key={k}>
          {fields[k]}
          <select
            value={data[k] ?? ""}
            onChange={(e) => change({ [k]: e.target.value })}
          >
            <option value="">未評分</option>
            {[1, 2, 3, 4, 5].map((i) => (
              <option key={i} value={i}>
                {i} 分
              </option>
            ))}
          </select>
        </label>
      ))}
      <label>
        看屋時間
        <input
          type="datetime-local"
          value={data.visit ?? ""}
          onChange={(e) => change({ visit: e.target.value })}
        />
      </label>
      <label>
        待辦
        <input
          maxLength={600}
          value={data.todo ?? ""}
          onChange={(e) => change({ todo: e.target.value })}
        />
      </label>
    </details>
  );
}
export function Backup({
  pins,
  points,
  replace,
}: {
  pins: Place[];
  points: Place[];
  replace: (ids: string[]) => void;
}) {
  const [msg, say] = useState("");
  function download(json: boolean) {
    const data = notes(),
      homes = pins.map((p) => ({
        id: p.id,
        name: p.name,
        note: data[p.id] ?? ({} as Note),
      }));
    const text = json
      ? JSON.stringify({ version: 1, homes })
      : csv([
          ["地點", ...Object.values(fields)],
          ...homes.map((p) => [p.name, ...keys.map((k) => p.note[k] ?? "")]),
        ]);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([text], {
        type: json ? "application/json" : "text/csv;charset=utf-8",
      }),
    );
    link.download = "CityScope." + (json ? "json" : "csv");
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  }
  return (
    <details className="homeBackup">
      <summary>收藏備份與還原</summary>
      <p>
        檔案含個人筆記、費用與約看時間，請妥善保管。CSV 供閱讀，JSON 可還原。
      </p>
      <button disabled={!pins.length} onClick={() => download(false)}>
        匯出 CSV
      </button>
      <button disabled={!pins.length} onClick={() => download(true)}>
        備份 JSON
      </button>
      <label>
        還原 JSON
        <input
          type="file"
          accept=".json"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            try {
              if (f.size > 200000) throw Error();
              const data = restore(
                await f.text(),
                new Set(
                  points.filter((p) => p.kind !== "pin").map((p) => p.id),
                ),
              );
              if (!confirm("以備份取代目前所有住所收藏、筆記及約看資料？"))
                return;
              const prev = localStorage.getItem(notebookKey);
              localStorage.setItem(notebookKey, JSON.stringify(data));
              try {
                replace(Object.keys(data));
              } catch {
                if (prev === null) localStorage.removeItem(notebookKey);
                else localStorage.setItem(notebookKey, prev);
                throw Error();
              }
              say("已還原 " + Object.keys(data).length + " 筆收藏");
            } catch {
              say("無法還原，請檢查檔案、地區資料及儲存空間。");
            }
          }}
        />
      </label>
      <p role="status">{msg}</p>
    </details>
  );
}
export function Board({ items }: { items: Details[] }) {
  const [filters, setFilters] = useState(["", "", ""]),
    [plans, setPlans] = useState([
      ["", "", "", ""],
      ["", "", "", ""],
    ]),
    [only, show] = useState(false);
  const data = notes();
  const inputs = (
    labels: string[],
    list: string[],
    set: (l: string[]) => void,
  ) =>
    labels.map((label, i) => (
      <label key={label}>
        {label}
        <input
          inputMode="numeric"
          maxLength={8}
          value={list[i]}
          onChange={(e) => {
            const v = e.target.value;
            if (/^\d*$/.test(v)) set(list.map((s, j) => (j === i ? v : s)));
          }}
        />
      </label>
    ));
  const appointments = items
    .map(({ p }) => ({ p, n: data[p.id] }))
    .filter((x) => x.n?.visit)
    .sort((a, b) => a.n.visit!.localeCompare(b.n.visit!));
  return (
    <details className="homeBoard">
      <summary>選址條件、生活費與行事曆</summary>
      <p>
        先在各住所「租金、評分與約看」輸入月租、單程分鐘與月交通費。距離為直線，缺值不列入符合。篩選及情境只在本次頁面使用。
      </p>
      {inputs(
        ["月租上限（元）", "通勤上限（分）", "捷運距離上限（公尺）"],
        filters,
        setFilters,
      )}
      <label>
        <input
          type="checkbox"
          checked={only}
          onChange={(e) => show(e.target.checked)}
        />
        只看符合條件
      </label>
      {plans.map((plan, i) => (
        <fieldset key={i}>
          <legend>方案{"甲乙"[i]} · 每月元</legend>
          {inputs(["收入", "水電", "餐費", "管理費"], plan, (next) =>
            setPlans(plans.map((v, j) => (i === j ? next : v))),
          )}
        </fieldset>
      ))}
      <small>支出含月租與交通費，無支出請填 0。未填完整不試算。</small>
      {items.map(({ p, stations }) => {
        const n = data[p.id] ?? {},
          dist = stations[0].partial ? null : stations[0].d;
        const { reasons, issues } = judge(n, dist, filters);
        if (only && issues.length) return null;
        return (
          <article key={p.id}>
            <h3>{p.name}</h3>
            <strong>
              {issues.length
                ? "未入選 · " + issues.join("、")
                : reasons.length
                  ? "推薦 · " + reasons.join("、")
                  : "尚未限制條件"}
            </strong>
            <p>
              租金 {n.rent || "—"} 元 · 單程 {n.trip || "—"} 分 · 捷運{" "}
              {dist != null && Number.isFinite(dist)
                ? Math.round(dist) + " m"
                : "待確認"}
            </p>
            <p>
              採光 {n.light || "—"} · 安靜 {n.quiet || "—"} · 屋況{" "}
              {n.room || "—"}
            </p>
            {plans.map((plan, i) => {
              const result = budget(n, plan);
              return (
                <p key={i}>
                  方案{"甲乙"[i]}　
                  {result
                    ? "支出 " +
                      result.total +
                      " 元 · 結餘 " +
                      result.left +
                      " 元"
                    : "待補資料"}
                </p>
              );
            })}
          </article>
        );
      })}
      <h3>看屋行事曆</h3>
      {appointments.length
        ? appointments.map(({ p, n }) => (
            <p key={p.id}>
              {n.visit!.replace("T", " ")} · {p.name} ｜ {n.todo || "無待辦"}
            </p>
          ))
        : "尚無預約"}
    </details>
  );
}
