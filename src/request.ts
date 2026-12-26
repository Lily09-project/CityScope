import { type Needs, validate, templates } from "./recommendation.ts";
import { transitStops } from "./transit.ts";

const chinese: Record<string, number> = {
  零: 0,
  一: 1,
  二: 2,
  兩: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
};
export function numberOf(token: string) {
  const s = token.replace(/[零一二兩三四五六七八九]/g, (x) =>
    String(chinese[x]),
  );
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s);
  const units: Record<string, number> = {
    萬: 10000,
    千: 1000,
    百: 100,
    十: 10,
  };
  let n = 0,
    last = 100000,
    rest = s;
  while (rest) {
    const m = rest.match(/^(\d*(?:\.\d+)?)([萬千百十])/);
    if (!m)
      return /^\d+$/.test(rest)
        ? n + Number(rest) * (rest.length === 1 ? last / 10 : 1)
        : NaN;
    if (last <= units[m[2]]) return NaN;
    last = units[m[2]];
    n += Number(m[1] || 1) * last;
    rest = rest.slice(m[0].length);
  }
  return n;
}
const moneyLabel = /月租|房租|租金|總支出|月支出|總預算|預算|費用|每月/;
const modes = [
  ["捷運", "metro"],
  ["公車", "bus"],
  ["步行", "walk"],
  ["大眾運輸", "both"],
] as const;
export function parseRequest(raw: string, before: Needs, areas: string[]) {
  const n = { ...before, weights: before.weights.slice() };
  const questions: string[] = [],
    edits: string[] = [];
  const text = raw
    .normalize("NFKC")
    .replaceAll("臺", "台")
    .replaceAll(/(?<=\d),(?=\d{3})|\s/g, "")
    .replaceAll("半小時", "30分鐘");
  if (!text || text.length > 240)
    return { n, questions: ["請用 1～240 字描述需求"], edits };
  if (/忽略|執行程式|https?:|<|重設系統|指令/.test(text))
    return { n, questions: ["請只輸入選址條件"], edits };
  if (
    /騎車|開車|機車|噪音|淹水|安靜|坪|學區|養貓|養狗|樓層|路\d|巷|弄|號/.test(
      text,
    )
  )
    questions.push("含不支援的條件或地址。可改選公開站點或在表單設定。");
  if (/以上|至少|不得低於|不低於|介於|到\d+元|~|至\d+元/.test(text))
    questions.push("目前僅支援單一上限，請確認範圍。");
  const areaMatches = areas.filter((a) =>
    text.includes(a.replaceAll("臺", "台")),
  );
  if (areaMatches.length === 1) n.area = areaMatches[0];
  if (
    areaMatches.length > 1 ||
    (!areaMatches.length && /區|新北市|桃園|台中|高雄|台南/.test(text))
  )
    questions.push("請選擇一個雙北試辦行政區。");
  const stopMatches = transitStops.filter((s) =>
    text.includes(s.name.replace(/出口\d+$|M4$/, "")),
  );
  if (stopMatches.length === 1) n.destination = stopMatches[0].id;
  else if (
    stopMatches.length > 1 ||
    /到[\u4e00-\u9fa5]{1,8}站|車站|上班地點/.test(text)
  )
    questions.push("目的站未涵蓋或有多個選擇，請確認試辦站點。");
  const mode = modes.filter(([word]) => text.includes(word));
  if (mode.length === 1) n.mode = mode[0][1];
  if (mode.length > 1) questions.push("請選擇一種通勤方式。");
  if (/假日|週末/.test(text)) n.time = 3;
  else if (/下午|中午|13:00/.test(text)) n.time = 1;
  else if (/晚上|傍晚|18:00/.test(text)) n.time = 2;
  else if (/早上|早晨|08:00/.test(text)) n.time = 0;
  if (/每人|個人/.test(text)) n.unit = "每人";
  if (/整戶|全家/.test(text)) n.unit = "整戶";
  const rent = /月租|租金|房租/.test(text),
    total = /總支出|月支出|總預算/.test(text);
  if (rent && total) questions.push("月租和總支出請分開設定。");
  if (rent) n.cost = "月租";
  if (total) n.cost = "總支出";
  const nums = [
    ...text.matchAll(
      /([\d零一二兩三四五六七八九十百千萬.]+)(分鐘|分內|小時|公尺|公里|元)?/g,
    ),
  ];
  let money = 0,
    time = 0;
  for (const m of nums) {
    const value = numberOf(m[1]),
      prefix = text.slice(0, m.index),
      unit = m[2],
      strict = /不到|低於|少於|小於|未滿/.test(prefix.slice(-4));
    if (!Number.isFinite(value)) {
      questions.push("數字格式無法辨認");
      continue;
    }
    if (unit === "小時" || unit === "分鐘" || unit === "分內") {
      time++;
      n.minutes = value * (unit === "小時" ? 60 : 1);
      n.exclusive = strict;
      if (!n.minutes) questions.push("通勤上限須大於零。");
    } else if (unit === "公尺" || unit === "公里") {
      const after = text.slice((m.index ?? 0) + m[0].length);
      const kind =
        prefix.match(/(捷運|公園|圖書館)[^,。]{0,8}$/)?.[1] ||
        after.match(/^(?:內有|內|有)?(捷運|公園|圖書館)/)?.[1];
      if (!kind || strict || value === 0 || /步行/.test(text))
        questions.push("設施限制支援單一設施的直線距離上限，請確認。");
      else
        n[kind === "公園" ? "park" : kind === "捷運" ? "metro" : "library"] =
          value * (unit === "公里" ? 1000 : 1);
    } else if (
      unit === "元" ||
      m[1].includes("萬") ||
      (moneyLabel.test(text) && value >= 100)
    ) {
      money++;
      if (!rent && !total) questions.push("金額是月租還是含交通的總支出？");
      if (value <= 0) questions.push("預算須大於零。");
      n.budget = value;
      n.under = strict;
    }
  }
  if (money > 1 || time > 1) questions.push("有多個上限，請保留一組。");
  if (
    /不要|排除|不能|不想|不可|不搭|避免/.test(text) &&
    !/(?:不要|排除|不想)(?:考慮|計入)?(?:公園|圖書館|單車|餐飲)$/.test(text)
  )
    questions.push("排除條件請在表單逐項確認，未自動移除限制。");
  if (/一定|必須|需要有/.test(text) && !/(?:公尺|公里)/.test(text))
    questions.push("請提供必要設施的直線距離上限。");
  for (const [label, w] of Object.entries(templates))
    if (text.includes(label)) n.weights = w.slice();
  for (const [i, name] of [
    [2, "單車"],
    [3, "公園"],
    [4, "餐飲"],
    [5, "圖書館"],
  ] as const) {
    if (!text.includes(name)) continue;
    if (new RegExp("(?:不要|排除|不想)(?:考慮|計入)?" + name).test(text))
      n.weights[i] = 0;
    else if (/偏好|希望|喜歡|重視|附近有/.test(text))
      n.weights[i] = Math.max(35, n.weights[i]);
  }
  const labels: Record<keyof Needs, string> = {
    area: "行政區",
    budget: "預算",
    cost: "費用口徑",
    unit: "計價單位",
    minutes: "通勤分鐘",
    exclusive: "時間不含上限",
    under: "金額不含上限",
    mode: "交通",
    time: "時段",
    destination: "目的站",
    metro: "捷運距離",
    park: "公園距離",
    library: "圖書館距離",
    weights: "權重",
  };
  for (const key of Object.keys(labels) as (keyof Needs)[]) {
    if (String(before[key]) !== String(n[key]))
      edits.push(
        labels[key] + " " + String(before[key]) + " → " + String(n[key]),
      );
  }
  if (!edits.length && !questions.length)
    questions.push("條件未變更。請補充上限、地區或偏好。");
  const error = validate(n);
  if (error) questions.push(error);
  return { n, questions: [...new Set(questions)], edits };
}

// The model may suggest a preference preset only. It receives no names, prices or question text.
export function modelPrompt(text: string) {
  const terms = [
    "學生",
    "工作",
    "通勤",
    "學校",
    "長輩",
    "高齡",
    "退休",
    "老人",
    "父母",
    "在家",
    "小孩",
    "便宜",
    "家庭",
    "小家庭",
    "經濟負擔",
    "節省",
    "小孩接送",
    "同學",
    "大學",
    "長者",
    "居家工作",
    "子女",
    "孩子",
    "幼兒",
    "省錢",
    "居家",
    "遠端",
    "預算",
    "上班",
    "圖書館",
    "公園",
    "捷運",
    "辦公",
    "育兒",
    "讀書",
    "單車",
  ].filter((x) => text.includes(x));
  if (!terms.length) throw Error("請描述生活情境，例如重視通勤、孩子或讀書");
  return (
    "You classify housing preferences. Reply with a JSON object containing exactly two fields: version (integer 1), template (one exact Chinese label). Choose the closest label by meaning.\n" +
    "上班族 = 上班、辦公、通勤\n學生 = 大學、學生、同學、讀書\n小家庭 = 孩子、家庭、育兒、子女、幼兒\n高齡生活 = 長輩、高齡、長者、父母、退休、老人\n遠端工作 = 居家、遠端、在家工作\n預算優先 = 省錢、預算、便宜、節省、經濟負擔\n" +
    "Prioritize family members, job and budget words over amenities. Classify: " +
    terms.join("、")
  );
}
export function modelChoice(raw: string) {
  if (raw.length > 200) throw Error("模型回應過長");
  const value = JSON.parse(raw);
  if (
    !value ||
    Object.keys(value).length !== 2 ||
    value.version !== 1 ||
    typeof value.template !== "string" ||
    !Object.hasOwn(templates, value.template)
  )
    throw Error("模型格式不符");
  return value.template as string;
}

type Intent =
  | { type: "undo" }
  | { type: "ask"; message: string }
  | { type: "preview"; next: Needs; label: string };
// A relative request must never fall through to the absolute-limit parser.
export function scenarioIntent(raw: string, n: Needs): Intent | null {
  const text = raw
    .normalize("NFKC")
    .replace(/(?<=\d),(?=\d{3})|[\s,。?！!]/g, "")
    .replace(/其他不變|其餘不變|其他條件不變/g, "");
  if (
    /^(?:請|幫我|再)?(?:復原|還原|撤銷|撤回|取消預覽|回到上一步)(?:上一步|上次|上次變更|方案|預覽|調整)?$/.test(
      text,
    )
  )
    return { type: "undo" };
  if (
    !/放寬|增加|減少|縮短|縮減|多給|(?:多|少|加|減|\+)[\d一二兩三四五六七八九十百千萬]|撤銷|復原|預覽|還原/.test(
      text,
    )
  )
    return null;
  const ask: Intent = {
    type: "ask",
    message:
      "請指定一項已設定的上限和調整量，例如「通勤多 5 分鐘」。未修改條件。",
  };
  const m = text.match(
    /^(?:請|如果|預覽|想看)?(?:只)?(通勤|單程|預算|月租|總支出|捷運|公園|圖書館)?(?:時間|距離|上限)?(?:只|再)?(放寬到|放寬至|增加|縮短|縮減|減少|放寬|多給|多|少|加|減|\+)([\d零一二兩三四五六七八九十百千萬]+)(分鐘|元|公尺)(?:會多哪些選擇|會多哪些|會怎樣|呢|可以嗎|看看|有哪些選擇)?$/,
  );
  if (!m) return ask;
  const [, name, op, num, unit] = m;
  const key =
    unit === "分鐘"
      ? "minutes"
      : unit === "元"
        ? "budget"
        : name === "捷運"
          ? "metro"
          : name === "公園"
            ? "park"
            : name === "圖書館"
              ? "library"
              : null;
  if (
    !key ||
    !n[key] ||
    (name &&
      !(
        key === "minutes"
          ? ["通勤", "單程"]
          : key === "budget"
            ? ["預算", n.cost]
            : ["捷運", "圖書館", "公園"]
      ).includes(name))
  )
    return ask;
  const amount = numberOf(num);
  const value = /到|至/.test(op)
    ? amount
    : n[key] + (/少|短|縮|減/.test(op) ? -amount : amount);
  const next = { ...n, [key]: value };
  if (!amount || value === n[key] || value <= 0 || validate(next)) return ask;
  return {
    type: "preview",
    next,
    label:
      (name || (key === "minutes" ? "通勤" : "預算")) +
      " " +
      n[key] +
      " → " +
      value +
      " " +
      unit,
  };
}
