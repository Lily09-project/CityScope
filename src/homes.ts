import { numberOf } from "./board.ts";
export const checks = [
  "漏水與壁癌",
  "水壓與排水",
  "門窗及隔音",
  "消防與逃生",
  "電費與管理費",
  "租約及押金",
];
export type Home = {
  id: string;
  name: string;
  place: string;
  ll: [number, number];
  rent: string;
  size: string;
  minutes: string;
  fare: string;
  quality: string;
  pros: string;
  cons: string;
  done: string[];
  photos: string[];
};
export function blank(): Home {
  return {
    id: "",
    name: "",
    place: "",
    ll: [0, 0],
    rent: "",
    size: "",
    minutes: "",
    fare: "",
    quality: "",
    pros: "",
    cons: "",
    done: [],
    photos: [],
  };
}
export function validateHome(h: Home) {
  const issues: string[] = [];
  if (!h.name.trim()) issues.push("請填物件名稱");
  if (!numberOf(h.rent)) issues.push("月租須為正整數");
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(h.size) || +h.size <= 0)
    issues.push("坪數須大於零，最多兩位小數");
  if (numberOf(h.fare) == null) issues.push("請確認每月交通費");
  if (numberOf(h.minutes) == null || +h.minutes > 1440)
    issues.push("單趟通勤需在 0 到 1440 分鐘內");
  if (!/^[1-5]$/.test(h.quality)) issues.push("請選生活品質評分");
  return issues;
}
export function evaluate(h: Home, current: string, move: string) {
  const monthly = +h.rent + +h.fare;
  const base = numberOf(current),
    once = numberOf(move);
  const score = Math.round(
    40 * Math.max(0, 1 - +h.rent / 50000) +
      30 * Math.max(0, 1 - +h.minutes / 120) +
      6 * +h.quality,
  );
  return {
    score,
    per: Math.round(+h.rent / +h.size),
    annual: monthly * 12,
    diff: base === null || once === null ? null : (monthly - base) * 12 + once,
  };
}
export function readHomes(raw: string) {
  const rows = JSON.parse(raw);
  if (
    !Array.isArray(rows) ||
    new Set(rows.map((h) => h.id)).size !== rows.length
  )
    throw Error();
  for (const h of rows) {
    if (
      !h ||
      Object.keys(blank()).some(
        (k) =>
          !["done", "ll", "photos"].includes(k) && typeof h[k] !== "string",
      ) ||
      !h.id ||
      !Array.isArray(h.ll) ||
      h.ll.length !== 2 ||
      !h.ll.every(Number.isFinite) ||
      !Array.isArray(h.done) ||
      !h.done.every((v: string) => checks.includes(v)) ||
      !Array.isArray(h.photos) ||
      !h.photos.every(
        (p: string) =>
          typeof p === "string" && p.startsWith("data:image/jpeg;base64,"),
      ) ||
      validateHome(h).length
    )
      throw Error();
  }
  return rows as Home[];
}
