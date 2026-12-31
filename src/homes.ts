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
export function movingPlan(a: Home, b: Home, days: string, cost: string) {
  const count = numberOf(days),
    fee = numberOf(cost);
  const saving = +a.rent + +a.fare - +b.rent - +b.fare;
  return {
    saving,
    fee,
    trips:
      count === null || count > 31
        ? null
        : [+a.minutes * 2 * count, +b.minutes * 2 * count],
    months:
      fee === null
        ? null
        : fee === 0
          ? 0
          : saving > 0
            ? Math.ceil(fee / saving)
            : null,
  };
}
export function stayPlan(a: Home, b: Home, months: number, fee: number | null) {
  if (fee === null || !Number.isInteger(months) || months < 1 || months > 60)
    return null;
  const leftRate = +a.rent + +a.fare,
    rightRate = +b.rent + +b.fare;
  const saving = leftRate - rightRate;
  const left = months * leftRate,
    right = months * rightRate + fee;
  return {
    left,
    right,
    fee,
    net: left - right,
    firstCheaper: saving > 0 ? Math.floor(fee / saving) + 1 : null,
  };
}
// Each limit holds the other input fixed. Negative limits are infeasible.
export function stayDetails(
  a: Home,
  b: Home,
  months: number,
  fee: number | null,
) {
  const stay = stayPlan(a, b, months, fee);
  if (!stay) return null;
  const rentLimit =
    Math.floor((stay.left - stay.fee) / months) - Number(b.fare);
  const feeLimit = stay.net + stay.fee;
  const leftRate = stay.left / months,
    rightRate = (stay.right - stay.fee) / months;
  const lines = Array.from({ length: months + 1 }, (_, i) => {
    const left = i * leftRate,
      right = stay.fee + i * rightRate;
    return [i, left, right, left - right].join(",");
  });
  return {
    rentLimit,
    feeLimit,
    csv:
      "\uFEFF" +
      ["月份,左側累計元,右側累計含搬家費元,右側節省元", ...lines].join("\r\n"),
  };
}
export function rentOffer(
  a: Home,
  b: Home,
  months: number,
  fee: number | null,
  input: string,
) {
  const rent = numberOf(input);
  if (!rent) return null;
  const result = stayPlan(a, { ...b, rent: input }, months, fee);
  if (!result) return null;
  return {
    rent,
    total: result.right,
    net: result.net,
    discount: (Number(b.rent) - rent) * months,
  };
}
export function savingsGoal(
  a: Home,
  b: Home,
  months: number,
  fee: number | null,
  input: string,
) {
  const goal = numberOf(input);
  const stay = stayPlan(a, b, months, fee);
  if (goal === null || !stay) return null;
  const limit =
    Math.floor((stay.left - stay.fee - goal) / months) - Number(b.fare);
  return { goal, limit, cut: Math.max(0, Number(b.rent) - limit) };
}
export function leaseOptions(
  a: Home,
  b: Home,
  fee: number | null,
  offer: string,
  target: string,
) {
  const rent = numberOf(offer || b.rent);
  if (fee === null || !rent) return null;
  const goal = numberOf(target);
  const right = offer ? { ...b, rent: offer } : b;
  const net = (months: number) => stayPlan(a, right, months, fee)!.net;
  let first: number | null = null;
  if (goal !== null) {
    for (let i = 1; i <= 60; i++) {
      if (net(i) >= goal) {
        first = i;
        break;
      }
    }
  }
  return {
    rent,
    goal,
    first,
    basis: offer ? "議價月租" : "原月租",
    fee,
    terms: [6, 12, 24, 36].map((months) => {
      const saving = net(months);
      return {
        months,
        net: saving,
        margin: goal === null ? null : saving - goal,
      };
    }),
  };
}
export function leaseCsv(plan: NonNullable<ReturnType<typeof leaseOptions>>) {
  return (
    "\uFEFF" +
    [
      "租期月數,租金依據,右側月租元,搬家費元,右側節省元,目標元,超出目標元（負數表示不足）,60個月內首次達標月份",
      ...plan.terms.map((t) =>
        [
          t.months,
          plan.basis,
          plan.rent,
          plan.fee,
          t.net,
          plan.goal,
          t.margin,
          plan.first,
        ].join(","),
      ),
    ].join("\r\n")
  );
}
export function compareHomes(a: Home, b: Home) {
  const x = evaluate(a, "", ""),
    y = evaluate(b, "", "");
  const rows: [string, number, number][] = [
    ["月租（元）", +a.rent, +b.rent],
    ["月交通費（元）", +a.fare, +b.fare],
    ["月支出（元）", x.annual / 12, y.annual / 12],
    ["年支出（元）", x.annual, y.annual],
    ["單趟（分）", +a.minutes, +b.minutes],
    ["室內坪數", +a.size, +b.size],
    ["每坪（元）", x.per, y.per],
    ["品質（分）", +a.quality, +b.quality],
    [
      "待查（項）",
      checks.length - a.done.length,
      checks.length - b.done.length,
    ],
    ["總分", x.score, y.score],
  ];
  return rows.map(([label, left, right]) => ({
    label,
    left,
    right,
    delta: Math.round((right - left) * 100) / 100,
  }));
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
