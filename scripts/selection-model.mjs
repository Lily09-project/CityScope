import { outputFormat } from "../src/localAI.ts";
import { modelPrompt, modelChoice } from "../src/request.ts";
const tuning = [
  "上班通勤",
  "學生讀書",
  "高齡長輩",
  "遠端居家工作",
  "子女育兒",
  "預算省錢",
];
const held = {
  上班族: ["捷運上班", "辦公通勤", "工作日搭捷運通勤"],
  學生: ["我在大學讀書", "和同學一起用圖書館", "學生想騎單車"],
  高齡生活: ["跟退休父母同住", "長者喜歡公園", "家裡有老人"],
  遠端工作: ["在家辦公", "遠端工作者重視圖書館", "居家工作想去公園"],
  小家庭: ["小孩接送", "幼兒在家附近上學", "孩子喜歡公園"],
  預算優先: ["便宜實惠", "節省生活費", "經濟負擔要小"],
};
const reserve = {
  上班族: ["上班族去辦公", "通勤搭單車", "上班要搭捷運通勤"],
  學生: ["大學同學一起住", "正在讀書", "學生想去圖書館"],
  高齡生活: ["照顧高齡父母", "退休長者去公園", "長輩公園散步"],
  遠端工作: ["在家工作", "遠端辦公", "居家工作者喜歡單車"],
  小家庭: ["小家庭週末去公園", "照顧學齡子女", "想帶孩子去圖書館"],
  預算優先: ["便宜省錢", "預算實在有限", "節省開銷找便宜住處"],
};
const unseen = {
  上班族: ["上班要騎單車", "每日辦公搭捷運", "兼顧通勤和公園"],
  學生: ["在大學找宿舍", "學生在公園讀書", "同學一起讀書"],
  高齡生活: ["退休老人", "照顧長輩去公園", "同住的父母已退休要搭捷運"],
  遠端工作: [
    "希望在家辦公兼顧公園",
    "遠端工作想用單車",
    "在家辦公也需要圖書館",
  ],
  小家庭: ["接送幼兒", "照顧子女想靠近公園", "帶小孩出門"],
  預算優先: ["較希望省錢", "想省錢又節省", "預算有限希望便宜"],
};
const cases = process.argv.includes("--tune")
  ? tuning.map((s, i) => [s, Object.keys(held)[i]])
  : Object.entries(
      process.argv.includes("--unseen")
        ? unseen
        : process.argv.includes("--reserve")
          ? reserve
          : held,
    ).flatMap(([name, queries]) => queries.map((s) => [s, name]));
const rounds = process.argv.includes("--tune") ? 1 : 3;
for (let trial = 1; trial <= rounds; trial++) {
  let ok = 0;
  const times = [];
  for (const [q, expect] of cases) {
    const start = performance.now();
    try {
      const r = await fetch("http://127.0.0.1:11434/api/generate", {
        method: "POST",
        signal: AbortSignal.timeout(15000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "gemma3:latest",
          prompt: modelPrompt(q),
          stream: false,
          format: outputFormat,
          options: { temperature: 0, num_predict: 512 },
        }),
      });
      const v = await r.json();
      const ms = Math.round(performance.now() - start);
      times.push(ms);
      const result = modelChoice(v.response);
      console.log(JSON.stringify({ trial, q, expect, ms, result }));
      if (result === expect) ok++;
    } catch (e) {
      console.log(JSON.stringify({ trial, q, expect, error: e.message }));
    }
  }
  times.sort((a, b) => a - b);
  console.log(
    JSON.stringify({
      trial,
      ok,
      total: cases.length,
      p50: times[Math.ceil(times.length * 0.5) - 1],
      p95: times[Math.ceil(times.length * 0.95) - 1],
    }),
  );
  if (ok !== cases.length) process.exitCode = 1;
}
