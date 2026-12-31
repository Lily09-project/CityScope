import type { Note } from "./plans.ts";
export const fields = {
  stage: "進度",
  memo: "筆記",
  summary: "試算摘要",
  rent: "月租",
  trip: "通勤分鐘",
  fare: "交通費",
  light: "採光",
  quiet: "安靜",
  room: "屋況",
  visit: "看屋時間",
  todo: "待辦",
};
export type Field = keyof typeof fields;
export function numberOf(v?: string) {
  return v && /^\d{1,8}$/.test(v) ? Number(v) : null;
}
export function budget(n: Note, scenario: string[]) {
  const [income, utilities, food, fees, rent, fare] = [
    ...scenario,
    n.rent,
    n.fare,
  ].map(numberOf);
  if ([income, utilities, food, fees, rent, fare].includes(null)) return null;
  const total = utilities! + food! + fees! + rent! + fare!;
  return { total, left: income! - total };
}
export function judge(n: Note, metro: number | null, filters: string[]) {
  const values = [numberOf(n.rent), numberOf(n.trip), metro];
  const reasons: string[] = [],
    issues: string[] = [];
  filters.forEach((v, i) => {
    if (!v) return;
    const max = numberOf(v),
      value = values[i],
      label = ["月租", "通勤", "捷運距離"][i];
    if (max === null || value === null || !Number.isFinite(value))
      issues.push(label + "待確認");
    else if (value > max)
      issues.push(label + "超出 " + Math.round(value - max));
    else reasons.push(label + "符合");
  });
  return { reasons, issues };
}
export function restore(text: string, ids: Set<string>) {
  const rows = JSON.parse(text);
  if (
    rows?.version !== 1 ||
    !Array.isArray(rows.homes) ||
    !rows.homes.length ||
    rows.homes.length > 4
  )
    throw Error();
  const records: Record<string, Note> = Object.create(null);
  for (const row of rows.homes) {
    if (
      !ids.has(row.id) ||
      records[row.id] ||
      !row.note ||
      Array.isArray(row.note) ||
      typeof row.note !== "object"
    )
      throw Error();
    for (const [k, v] of Object.entries(row.note)) {
      if (
        !Object.hasOwn(fields, k) ||
        typeof v !== "string" ||
        v.length > (k === "summary" ? 4096 : 600)
      )
        throw Error();
      if (!v) continue;
      if (["rent", "trip", "fare"].includes(k) && numberOf(v) === null)
        throw Error();
      if (["light", "quiet", "room"].includes(k) && !/^[1-5]$/.test(v))
        throw Error();
      if (
        k === "visit" &&
        (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v) || isNaN(Date.parse(v)))
      )
        throw Error();
      if (k === "stage" && !["待看", "已看", "考慮中", "淘汰"].includes(v))
        throw Error();
    }
    records[row.id] = row.note;
  }
  return records;
}
export function csv(rows: string[][]) {
  return (
    "\uFEFF" +
    rows
      .map((row) =>
        row
          .map(
            (s) =>
              '"' +
              (/^\s*[=+@-]/.test(s) ? "'" : "") +
              s.replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n")
  );
}
