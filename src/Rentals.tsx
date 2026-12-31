import { useState } from "react";
import { createPortal } from "react-dom";
import { type Place } from "./model.ts";
import {
  blank,
  compareHomes,
  movingPlan,
  stayPlan,
  stayDetails,
  rentOffer,
  savingsGoal,
  leaseOptions,
  leaseCsv,
  readHomes,
  evaluate,
  checks,
  validateHome,
  type Home,
} from "./homes.ts";
import "./rentals.css";
const key = "cityscope.private.homes.1";
function RentalPair({
  homes,
  cost,
  move,
}: {
  homes: Home[];
  cost: string;
  move: (v: string) => void;
}) {
  const [days, setDays] = useState("20");
  const [months, setMonths] = useState(12);
  const [offer, setOffer] = useState({ id: "", value: "" });
  const [target, setTarget] = useState("");
  const [ids, choose] = useState([homes[0].id, homes[1].id]);
  const [different, filter] = useState(false);
  const a = homes.find((h) => h.id === ids[0]) ?? homes[0];
  const b =
    homes.find((h) => h.id === ids[1] && h !== a) ??
    homes.find((h) => h !== a)!;
  const all = compareHomes(a, b);
  const plan = movingPlan(a, b, days, cost);
  const stay = stayPlan(a, b, months, plan.fee);
  const details = stayDetails(a, b, months, plan.fee);
  const money = (v: number) => v.toLocaleString("zh-TW") + " 元";
  const proposed = offer.id === b.id ? offer.value : "";
  const quote = rentOffer(a, b, months, plan.fee, proposed);
  const goal = savingsGoal(a, b, months, plan.fee, target);
  const leases = leaseOptions(a, b, plan.fee, proposed, target);
  const progress =
    leases && leases.goal !== null
      ? `目標 ${money(leases.goal)}，` +
        (leases.first === null
          ? "60 個月內未達標。"
          : `第 ${leases.first} 個月首次達標。`)
      : "";
  const marginLabel = (margin: number | null) =>
    margin === null
      ? ""
      : margin === 0
        ? "剛好達標"
        : (margin < 0 ? "還差 " : "超出 ") + money(Math.abs(margin));
  const guidance = !goal
    ? plan.fee === null
      ? "請先填寫搬家費。"
      : "請填入 0～99,999,999 的整數。"
    : goal.limit < 0
      ? "即使免租也無法達標。"
      : goal.limit === 0
        ? "只有免租才能達標。"
        : `月租上限 ${money(goal.limit)}。` +
          (goal.cut ? `原月租至少要降 ${money(goal.cut)}。` : "原月租已達標。");
  const difference = (v: number) =>
    v === 0 ? "相同" : (v > 0 ? "少付 " : "多付 ") + money(Math.abs(v));
  const offerSummary = quote
    ? `右側試算月租 ${money(quote.rent)}，${months} 個月含搬家費共 ${money(quote.total)}。與右側原價相比${difference(quote.discount)}，與左側相比${difference(quote.net)}。`
    : "";
  function selectPair(next: string[]) {
    setTarget("");
    setOffer({ id: "", value: "" });
    choose(next);
  }
  const summary = stay
    ? `住 ${months} 個月，左側累計 ${money(stay.left)}，右側累計 ${money(stay.right)}。` +
      (stay.net === 0
        ? "期末支出相同。"
        : "右側" +
          (stay.net > 0 ? "省下 " : "多付 ") +
          money(Math.abs(stay.net)) +
          "。") +
      (stay.firstCheaper === null
        ? "右側沒有成本優勢。"
        : (stay.firstCheaper > months ? "超出所選期間，" : "") +
          `右側從第 ${stay.firstCheaper} 個月起較省。`)
    : "填入搬家費後即可比較累計支出。";
  const scale = stay ? Math.max(stay.left, stay.right, 1) : 1;
  const y = (cost: number) => 128 - (108 * cost) / scale;
  const marker =
    stay?.firstCheaper && stay.firstCheaper <= months
      ? 12 + (296 * stay.firstCheaper) / months
      : null;
  const duration = (v: number) =>
    Math.floor(v / 60) + " 小時 " + (v % 60) + " 分";
  const time = plan.trips
    ? "每月 " +
      days +
      " 天，每天往返一次。左側 " +
      duration(plan.trips[0]) +
      "，右側 " +
      duration(plan.trips[1]) +
      "。" +
      (plan.trips[0] === plan.trips[1]
        ? "兩側相同。"
        : "右側每月" +
          (plan.trips[0] > plan.trips[1] ? "節省 " : "多花 ") +
          duration(Math.abs(plan.trips[0] - plan.trips[1])) +
          "。")
    : "請輸入 0～31 的整數天數。";
  const recovery =
    plan.fee === null
      ? "請填寫一次搬家支出，無支出填 0。"
      : plan.months === 0
        ? "無搬家成本需回收。"
        : plan.months === null
          ? "月支出未下降，無法靠每月差額回收。"
          : "約 " + plan.months + " 個月回收搬家成本。";
  const balance =
    plan.saving === 0
      ? "每月支出相同"
      : (plan.saving > 0 ? "每月省下 " : "每月多付 ") +
        Math.abs(plan.saving).toLocaleString("zh-TW") +
        " 元";
  const rows = all.filter((row) => !different || row.delta !== 0);
  return (
    <details className="rentalPair">
      <summary>兩間物件並排比較</summary>
      <div>
        {[a, b].map((v, i) => (
          <label key={i}>
            {i ? "右側物件" : "左側物件"}
            <select
              value={v.id}
              onChange={(e) => {
                const next = [a.id, b.id];
                if (next[1 - i] === e.target.value) next.reverse();
                else next[i] = e.target.value;
                selectPair(next);
              }}
            >
              {homes.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <button onClick={() => selectPair([b.id, a.id])}>交換左右</button>
      <label>
        <input
          type="checkbox"
          checked={different}
          onChange={(e) => filter(e.target.checked)}
        />
        只看不同項目
      </label>
      <small>支出包含月租與交通費，不含搬家費。正數表示右側較高。</small>
      {rows.length ? (
        <table>
          <caption>右側減左側</caption>
          <thead>
            <tr>
              <th>項目</th>
              <th>左</th>
              <th>右</th>
              <th>差額</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ label, left, right, delta }) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{left.toLocaleString("zh-TW")}</td>
                <td>{right.toLocaleString("zh-TW")}</td>
                <td>
                  {delta > 0 ? "+" : ""}
                  {delta.toLocaleString("zh-TW")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>兩間物件的比較數值相同。</p>
      )}
      <section className="movePlan">
        <h2>從左側搬到右側</h2>
        <label>
          每月到班天數
          <input
            inputMode="numeric"
            maxLength={2}
            value={days}
            onChange={(e) => setDays(e.target.value)}
          />
        </label>
        <p>{time}</p>
        <label>
          搬家費（元）
          <input
            inputMode="numeric"
            maxLength={8}
            value={cost}
            onChange={(e) => move(e.target.value)}
          />
        </label>
        <strong>{balance}</strong>
        <p role="status">{recovery}</p>
        <small>
          以月租和固定月交通費計算，天數只影響時間。搬家費與下方首年試算共用，回收期向上取整月。
        </small>
        <section className="stayPlan">
          <h3>累計居住支出</h3>
          <label>
            預計居住 {months} 個月
            <input
              type="range"
              min="1"
              max="60"
              value={months}
              onChange={(e) => setMonths(+e.target.value)}
            />
          </label>
          {stay && (
            <>
              <small>
                左側實線從零起算，右側虛線從搬家費起算。
                {marker !== null ? "直線標出右側首次較省的月份。" : ""}
              </small>
              <svg role="img" aria-label={summary} viewBox="0 0 320 158">
                <path
                  d="M12 20V128H308 M12 74H308 M12 20H308"
                  stroke="#b6cccf"
                  fill="none"
                />
                {marker !== null && (
                  <line
                    x1={marker}
                    x2={marker}
                    y1="14"
                    y2="132"
                    stroke="#526070"
                    strokeDasharray="3 3"
                  />
                )}
                <line
                  x1="12"
                  y1="128"
                  x2="308"
                  y2={y(stay.left)}
                  stroke="#00685d"
                  strokeWidth="4"
                />
                <line
                  x1="12"
                  y1={y(stay.fee)}
                  x2="308"
                  y2={y(stay.right)}
                  stroke="#9d4210"
                  strokeWidth="3"
                  strokeDasharray="8 5"
                />
                <text x="12" y="150">
                  第 0 月
                </text>
                <text x="308" y="150" textAnchor="end">
                  第 {months} 月
                </text>
              </svg>
            </>
          )}
          <p role="status">{summary}</p>
          {details && (
            <div className="stayLimits">
              <strong>住滿 {months} 個月不多花錢的上限</strong>
              <small>每次只調整一項，其他金額維持原值。</small>
              <dl>
                <dt>右側月租</dt>
                <dd>
                  {details.rentLimit < 0
                    ? "免租仍超支"
                    : money(details.rentLimit)}
                </dd>
                <dt>搬家費</dt>
                <dd>
                  {details.feeLimit < 0
                    ? "免搬家費仍超支"
                    : money(details.feeLimit)}
                </dd>
              </dl>
              <a
                href={
                  "data:text/csv;charset=utf-8," +
                  encodeURIComponent(details.csv)
                }
                download={`CityScope-${months}-months.csv`}
              >
                下載逐月明細 CSV
              </a>
              <small>
                僅含月份、兩側累計支出及右側節省金額。負數表示多付。
              </small>
            </div>
          )}
        </section>
        <section className="goalPlan">
          <h3>從節省目標反推月租</h3>
          <label>
            住滿 {months} 個月想省下（元）
            <input
              inputMode="numeric"
              maxLength={8}
              placeholder="例如 50000"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
          </label>
          <small>
            與留在左側相比，含交通費與一次搬家費。填 0 表示不多花錢。
          </small>
          {target && <p role="status">{guidance}</p>}
          {goal && goal.limit > 0 && goal.cut > 0 && (
            <button
              type="button"
              onClick={() => setOffer({ id: b.id, value: String(goal.limit) })}
            >
              將上限帶入議價試算
            </button>
          )}
        </section>
        <section className="offerPlan">
          <h3>試算議價結果</h3>
          <label>
            右側議價月租（元）
            <input
              inputMode="numeric"
              maxLength={8}
              value={proposed}
              placeholder={b.rent}
              onChange={(e) => setOffer({ id: b.id, value: e.target.value })}
            />
          </label>
          <small>
            原月租 {money(+b.rent)}
            。議價會套用到租期比較及列印報告。物件、上方圖表與逐月 CSV
            保留原價。切換物件會清空。
          </small>
          <p role="status">
            {proposed
              ? offerSummary ||
                (plan.fee === null ? "請先填寫搬家費。" : "月租須為正整數。")
              : ""}
            {quote &&
              goal &&
              (quote.net >= goal.goal
                ? " 已達節省目標。"
                : " 距離目標還差 " + money(goal.goal - quote.net) + "。")}
          </p>
        </section>
        {leases && (
          <details className="leaseOptions">
            <summary>比較不同租期</summary>
            <small>
              右側採用{leases.basis} {money(leases.rent)}
              ，與左側相比，含交通費和一次搬家費。
            </small>
            <p role="status">
              {progress || "填入有效節省目標後可查看首次達標月份。"}
            </p>
            <small>
              選擇租期會同步更新上方試算，原價圖表與 CSV 仍按原租金計算。
            </small>
            <div>
              {leases.terms.map((term) => (
                <button
                  key={term.months}
                  type="button"
                  aria-pressed={months === term.months}
                  onClick={() => setMonths(term.months)}
                >
                  {term.months} 個月
                  <br />
                  {difference(term.net)}
                  {term.margin !== null && (
                    <small>{marginLabel(term.margin)}</small>
                  )}
                </button>
              ))}
            </div>
            {leases.first !== null && (
              <button type="button" onClick={() => setMonths(leases.first!)}>
                套用首次達標租期（{leases.first} 個月）
              </button>
            )}
            <small role="status">目前選擇 {months} 個月</small>
            <a
              download="CityScope-lease-options.csv"
              href={
                "data:text/csv;charset=utf-8," +
                encodeURIComponent(leaseCsv(leases))
              }
            >
              下載四種租期比較 CSV
            </a>
          </details>
        )}
        <button
          onClick={() => {
            document.body.classList.add("printPair");
            window.addEventListener(
              "afterprint",
              () => document.body.classList.remove("printPair"),
              { once: true },
            );
            window.print();
          }}
        >
          列印完整雙物件報告
        </button>
        <small>含物件名稱與全部十項數值，不含地址欄位、筆記與照片。</small>
      </section>
      {createPortal(
        <section className="pairSheet">
          <h1>CityScope · 租屋物件比較</h1>
          <p>左側　{a.name}</p>
          <p>右側　{b.name}</p>
          <table>
            <caption>差額為右側減左側</caption>
            <thead>
              <tr>
                <th>項目</th>
                <th>左側</th>
                <th>右側</th>
                <th>差額</th>
              </tr>
            </thead>
            <tbody>
              {all.map((r) => (
                <tr key={r.label}>
                  <th scope="row">{r.label}</th>
                  <td>{r.left}</td>
                  <td>{r.right}</td>
                  <td>
                    {r.delta > 0 ? "+" : ""}
                    {r.delta}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <h2>從左側搬到右側</h2>
          <p>{time}</p>
          <p>
            {balance}。
            {plan.fee !== null ? "一次搬家支出 " + plan.fee + " 元。" : ""}
            {recovery}
          </p>
          <p>{summary}</p>
          {quote && <p>議價試算　{offerSummary}</p>}
          {leases && (
            <p className="leasePrint">
              租期比較（{leases.basis} {money(leases.rent)}）{progress}
              <br />
              {leases.terms
                .map(
                  (t) =>
                    `${t.months} 個月${difference(t.net)}${t.margin === null ? "" : "（" + marginLabel(t.margin) + "）"}`,
                )
                .join("、")}
            </p>
          )}
          <small>
            月支出含月租與固定月交通費。回收期按整月向上取整，不計通勤時間的金錢價值。
          </small>
        </section>,
        document.body,
      )}
    </details>
  );
}
function stored() {
  try {
    return readHomes(localStorage.getItem(key) ?? "[]");
  } catch {
    return null;
  }
}
async function resize(f: File) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(f.type) ||
    f.size > 12000000
  )
    throw Error();
  const img = await createImageBitmap(f);
  try {
    const scale = Math.min(1, 640 / Math.max(img.width, img.height)),
      c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.width * scale));
    c.height = Math.max(1, Math.round(img.height * scale));
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.76);
  } finally {
    img.close();
  }
}
export function Rentals({
  place,
  locate,
}: {
  place: Place;
  locate: (ll: Home["ll"]) => void;
}) {
  const [rows, setRows] = useState(stored),
    [h, set] = useState(blank),
    [msg, say] = useState(""),
    [base, old] = useState(""),
    [cost, move] = useState(""),
    [busy, wait] = useState(false);
  const update = (patch: Partial<Home>) => {
    set((prev) => ({ ...prev, ...patch }));
    say("");
  };
  function persist(next: Home[]) {
    if (JSON.stringify(stored()) !== JSON.stringify(rows)) {
      say("其他分頁已變更物件，請重新載入。");
      return;
    }
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setRows(next);
      set(blank());
      say("已更新本機物件");
    } catch {
      say("無法儲存，請檢查瀏覽器空間或減少照片。原紀錄未變更。");
    }
  }
  const ranked = rows
    ?.map((v) => ({ v, ...evaluate(v, base, cost) }))
    .sort((a, b) => b.score - a.score);
  return (
    <details className="rentals" id="rentals">
      <summary>我的租屋物件與比較報告</summary>
      <p>
        只存於此瀏覽器，不會加入分享網址及住所收藏備份。離開前請儲存，清除網站資料會失去照片與紀錄。
      </p>
      {!rows ? (
        <p role="alert">本機資料異常或不可讀，已停用寫入以保留原檔。</p>
      ) : (
        <>
          <fieldset disabled={busy}>
            <legend>
              {h.id ? "編輯" : "新增"} · {h.id ? h.place : place.name}
            </legend>
            <label>
              物件名稱
              <input
                maxLength={60}
                value={h.name}
                onChange={(e) => update({ name: e.target.value })}
              />
            </label>
            {(
              [
                ["rent", "月租（元）"],
                ["size", "室內坪數"],
                ["minutes", "單趟通勤（分）"],
                ["fare", "每月交通費（元）"],
              ] as const
            ).map(([k, title]) => (
              <label key={k}>
                {title}
                <input
                  inputMode="decimal"
                  maxLength={8}
                  value={h[k]}
                  onChange={(e) => update({ [k]: e.target.value })}
                />
              </label>
            ))}
            <label>
              生活品質
              <select
                value={h.quality}
                onChange={(e) => update({ quality: e.target.value })}
              >
                <option value="">請評分</option>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n} 分
                  </option>
                ))}
              </select>
            </label>
            <h2>
              看屋檢查 · {h.done.length} / {checks.length}
            </h2>
            {checks.map((t) => (
              <label key={t}>
                <input
                  type="checkbox"
                  checked={h.done.includes(t)}
                  onChange={(e) =>
                    update({
                      done: e.target.checked
                        ? [...h.done, t]
                        : h.done.filter((v) => v !== t),
                    })
                  }
                />
                {t}
              </label>
            ))}
            <label>
              優點
              <textarea
                maxLength={500}
                value={h.pros}
                onChange={(e) => update({ pros: e.target.value })}
              />
            </label>
            <label>
              缺點
              <textarea
                maxLength={500}
                value={h.cons}
                onChange={(e) => update({ cons: e.target.value })}
              />
            </label>
            <label>
              加入照片（最多四張）
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={h.photos.length >= 4}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  wait(true);
                  try {
                    const p = await resize(f);
                    update({ photos: [...h.photos, p] });
                  } catch {
                    say("照片無法處理，請選用 12 MB 內的 JPG、PNG 或 WebP。");
                  } finally {
                    wait(false);
                  }
                }}
              />
            </label>
            {h.photos.map((p, i) => (
              <div key={i}>
                <img src={p} alt={"看屋照片 " + (i + 1)} />
                <button
                  onClick={() =>
                    update({ photos: h.photos.filter((_, j) => i !== j) })
                  }
                >
                  移除照片 {i + 1}
                </button>
              </div>
            ))}
            <button
              className="saveRental"
              onClick={() => {
                const issues = validateHome(h);
                if (
                  rows.some(
                    (v) => v.id !== h.id && v.name.trim() === h.name.trim(),
                  )
                )
                  issues.push("物件名稱重複");
                if (issues.length) {
                  say(issues.join("、"));
                  return;
                }
                persist(
                  h.id
                    ? rows.map((v) => (v.id === h.id ? h : v))
                    : [
                        ...rows,
                        {
                          ...h,
                          id: crypto.randomUUID(),
                          ll: place.ll,
                          place: place.name,
                        },
                      ],
                );
              }}
            >
              {h.id ? "儲存變更" : "儲存物件"}
            </button>
            <button
              onClick={() => {
                set(blank());
                say("");
              }}
            >
              清空表單
            </button>
          </fieldset>
          <p role="status">{msg}</p>
          {rows.length >= 2 && (
            <RentalPair homes={rows} cost={cost} move={move} />
          )}
          {!!rows.length && (
            <section className="rentalReport">
              <h2>物件比較報告</h2>
              <label>
                搬家前每月租金加交通費
                <input
                  value={base}
                  inputMode="numeric"
                  maxLength={8}
                  onChange={(e) => old(e.target.value)}
                />
              </label>
              <label>
                一次搬家支出
                <input
                  value={cost}
                  inputMode="numeric"
                  maxLength={8}
                  onChange={(e) => move(e.target.value)}
                />
              </label>
              <small>
                金額以元計，無支出請填
                0。年差額含一次搬家支出，負數代表節省。月租由 0 至 5 萬、通勤由
                0 至 120 分鐘分別從 40、30 分遞減至零，品質每級 6 分。同分並列。
              </small>
              {ranked?.map(({ v, per, annual, diff, score }) => (
                <article key={v.id}>
                  <h3>
                    {score === ranked[0].score ? "推薦 · " : ""}
                    {v.name} ｜ {score} 分
                  </h3>
                  <p>
                    {v.place} · {v.size} 坪 · 每坪 {per} 元
                  </p>
                  <p>
                    月租 {v.rent} 元 · 單趟 {v.minutes} 分 · 品質 {v.quality} 分
                  </p>
                  <p>全年租金與交通費 {annual} 元</p>
                  <strong>
                    {diff === null
                      ? "請填寫兩筆有效金額以比較"
                      : "首年差額 " + (diff > 0 ? "+" : "") + diff + " 元"}
                  </strong>
                  <p>優點　{v.pros || "未填"}</p>
                  <p>缺點　{v.cons || "未填"}</p>
                  <p>
                    待查　
                    {checks.filter((t) => !v.done.includes(t)).join("、") ||
                      "全部完成"}
                  </p>
                  {v.photos.map((p, i) => (
                    <img src={p} key={i} alt={v.name + " 照片 " + (i + 1)} />
                  ))}
                  <div>
                    <button onClick={() => locate(v.ll)}>定位物件</button>
                    <button
                      disabled={busy}
                      onClick={() => {
                        set(v);
                        say("");
                        document
                          .getElementById("rentals")
                          ?.scrollIntoView({ block: "start" });
                      }}
                    >
                      編輯物件
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => {
                        if (confirm("刪除 " + v.name + " 及照片？"))
                          persist(rows.filter((r) => r.id !== v.id));
                      }}
                    >
                      刪除物件
                    </button>
                  </div>
                </article>
              ))}
            </section>
          )}
        </>
      )}
    </details>
  );
}
