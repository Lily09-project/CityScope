import { stamp } from "./stamp.ts";
import { Quality } from "./Quality.tsx";
import { retainedText, type Data } from "./model.ts";
export default function Report({
  data,
  revision,
  parkDate,
  daily,
  dormant,
  overdue,
}: {
  data: Data;
  revision: string;
  parkDate: string;
  daily: string;
  dormant: boolean;
  overdue: boolean;
}) {
  return (
    <section className="card docs">
      {data.extension ? (
        <section className="nt-report">
          <h2>新北市 · 29 區</h2>
          <p>
            獨立快照 {data.extension.revision}
            ，資料時間見下表。新北採手動驗證發布，不隨臺北每日更新。
          </p>
          <p>
            雙北單車合併查詢。新北捷運只顯示名錄內出口，公園只有分區名錄，餐飲缺定位資料。這三項不參與新北共同評分。跨市時可比較原始指標，或選「預算與單車」並填妥價格。
          </p>
          <p>
            住宅批次 {data.extension.housing.periods.join("、")}，交易日期{" "}
            {data.extension.housing.dates.join(" ～ ")}
            。新北市政府、臺北市政府與內政部提供開放資料。
          </p>
          {(["bike", "metro", "parkDirectory"] as const).map((k, i) => {
            const source = data.extension!.sources![k];
            return (
              <p key={k}>
                <a href={source.url}>
                  {["YouBike 站位", "捷運出口", "公園名錄"][i]}
                </a>{" "}
                ·{" "}
                {k === "parkDirectory"
                  ? source.rows
                  : data.extension!.stats[k]![2]}{" "}
                筆 · {source.fetched.slice(0, 10)}
              </p>
            );
          })}
          <details>
            <summary>逐區涵蓋與缺漏</summary>
            <div
              className="scroll"
              tabIndex={0}
              role="region"
              aria-label="逐區涵蓋與缺漏"
            >
              <table>
                <thead>
                  <tr>
                    <th>新北市</th>
                    <th>公園名錄列數</th>
                    <th>住宅揭露類型</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.keys(data.extension.areas).map((a) => (
                    <tr key={a}>
                      <td>{a}</td>
                      <td>{data.extension!.parkDirectory[a] ?? "未列"}</td>
                      <td>
                        {data.extension!.housing.byArea[a].length || "樣本不足"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          <a href="https://github.com/Lily09-project/CityScope/blob/main/docs/NEW_TAIPEI.md">
            新北來源、授權及限制 ↗
          </a>
        </section>
      ) : (
        <p role="status">新北資料未載入，僅提供臺北市結果。</p>
      )}
      <h2>臺北市 · 資料快照</h2>
      <p>雙北資料組合識別碼 {revision}</p>
      {!!data.retained?.length && (
        <p>部分來源這次更新失敗。{retainedText(data)}。其他來源各自更新。</p>
      )}
      <p>
        資料批次 {stamp(daily)}　計分版本 {data.model}　單車站資料{" "}
        {stamp(data.bikeTime)}
      </p>
      <p>
        公園資料定期檢查，最近擷取 {stamp(parkDate)}。
        {overdue ? "已超過七天，請留意資料時效。" : ""}
      </p>
      {dormant && <p>資料批次已超過 48 小時。分數僅反映該次快照。</p>}
      <p>
        生活圈使用 TWD97 TM2 公尺直線距離，不含步行阻隔、班次及路況。捷運 1,500
        m、單車 800 m、公園 1,200 m 以內線性給分，最近 100 分，達上限 0
        分。單車以設站為準。
      </p>
      <p>
        餐館業登記先依編號和地址去重，採 50 m 格心估計 500 m 內地點，滿 20 處給
        100 分。上下界取完全包含與相交格子。價格等於預算得 50 分，預算 80%
        或更低得滿分，達 120% 為零分。
      </p>
      <p>
        每個地點採相同分母。任一地點市界資料不完整，該項退出共同計分。個人落點和價格保留在本次頁面。街道底圖由
        OpenStreetMap 依可視區域供應，可在圖層中關閉。
      </p>
      <Quality data={data} />
      <p>
        房地交易採民國 {data.housing.periods.join("、")} 發布批次，交易日期{" "}
        {data.housing.dates.join(" ～ ")}
        。僅採住家用、備註空白且能拆分車位的房地交易。房型少於 10 筆省略，未滿
        30 筆隱藏單價。
      </p>
      <p>
        資料提供單位包含臺北市政府、臺北捷運公司、桃園捷運公司、交通部運輸資料流通服務平臺、內政部地政司與國土測繪中心。依各資料集授權標示使用及彙整。
      </p>
      <a href="https://github.com/Lily09-project/CityScope/blob/main/PLAN.md#3-資料來源與可行性">
        各資料來源與授權入口 ↗
      </a>
      <details>
        <summary>檢查原始檔 SHA-256</summary>
        {Object.entries(data.sha256).map(([k, v]) => (
          <p key={k}>
            {data.sources?.[k] ? (
              <>
                <a href={data.sources[k].url}>{k} 原始檔</a> ·{" "}
                {data.sources[k].rows} 筆 · {stamp(data.sources[k].fetched)}
                <br />
              </>
            ) : (
              k
            )}
            　{v}
          </p>
        ))}
      </details>
    </section>
  );
}
