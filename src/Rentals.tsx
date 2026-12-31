import { useState } from "react";
import { type Place } from "./model.ts";
import {
  blank,
  readHomes,
  evaluate,
  checks,
  validateHome,
  type Home,
} from "./homes.ts";
import "./rentals.css";
const key = "cityscope.private.homes.1";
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
