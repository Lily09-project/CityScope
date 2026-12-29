import { useEffect, useState } from "react";
import { unproject, type Place, type XY } from "./model.ts";

const groups = ["捷運出入口", "公園", "餐飲"] as const;
type Group = (typeof groups)[number];
type Row = [Group, string, number, number, string, string];
type Directory = { version: string; rows: Row[] };
const pageSize = 24;

function validRow(r: unknown): r is Row {
  return (
    Array.isArray(r) &&
    r.length === 6 &&
    groups.includes(r[0]) &&
    typeof r[1] === "string" &&
    !!r[1].trim() &&
    Number.isFinite(r[2]) &&
    Number.isFinite(r[3]) &&
    typeof r[4] === "string" &&
    /^[nw]\d+$/.test(r[5])
  );
}

export function NewTaipeiPoints({
  area,
  word,
  onSelect,
}: {
  area: string;
  word: string;
  onSelect: (p: Place) => void;
}) {
  const [data, setData] = useState<Directory>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [group, setGroup] = useState<Group>("捷運出入口");
  const [pagination, setPagination] = useState({ key: "", count: pageSize });
  useEffect(() => {
    const abort = new AbortController();
    const timeout = window.setTimeout(() => abort.abort(), 15000);
    let active = true;
    setFailed(false);
    fetch("./newtaipei-osm.json", { signal: abort.signal })
      .then((r) => {
        if (!r.ok) throw Error("新北補充點位下載失敗");
        return r.json();
      })
      .then((v) => {
        if (
          !Number.isFinite(Date.parse(v.version)) ||
          !Array.isArray(v.rows) ||
          !v.rows.length ||
          !v.rows.every(validRow)
        )
          throw Error("新北補充點位格式不符");
        if (active) setData(v);
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      active = false;
      abort.abort();
      clearTimeout(timeout);
    };
  }, [retry]);
  const clean = (s: string) =>
    s.normalize("NFKC").replaceAll("台", "臺").replace(/\s/g, "").toLowerCase();
  const search = clean(word);
  const key = JSON.stringify([area, search, group]);
  const limit = pagination.key === key ? pagination.count : pageSize;
  const rows =
    data?.rows.filter(
      (r) => r[4] === area && r[0] === group && clean(r[1]).includes(search),
    ) ?? [];
  return (
    <section aria-labelledby="nt-osm-heading">
      <h3 id="nt-osm-heading">新北補充點位</h3>
      <p>
        社群地圖標記，可加入比較。公園為代表點，餐飲與出入口仍可能有缺漏。生活圈分數沿用原資料。
      </p>
      {failed ? (
        <button type="button" onClick={() => setRetry(retry + 1)}>
          重試新北補充點位
        </button>
      ) : !data ? (
        <p role="status">正在讀取新北補充點位…</p>
      ) : (
        <>
          <label>
            補充點位類別{" "}
            <select
              value={group}
              onChange={(e) => setGroup(e.target.value as Group)}
            >
              {groups.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <p role="status">
            {rows.length
              ? `找到 ${rows.length} 處，顯示 ${Math.min(limit, rows.length)} 處`
              : "此區沒有符合的標記，實際設施待查。"}
          </p>
          <div className="areas">
            {rows.slice(0, limit).map(([, name, x, y, , id]) => {
              const xy: XY = [x, y];
              return (
                <button
                  type="button"
                  key={id}
                  onClick={() =>
                    onSelect({
                      xy,
                      ll: unproject(xy),
                      name,
                      id: "osm-" + id,
                      kind: "pin",
                    })
                  }
                >
                  {name}
                </button>
              );
            })}
          </div>
          {rows.length > limit && (
            <button
              type="button"
              className="more"
              onClick={() => setPagination({ key, count: limit + pageSize })}
            >
              顯示更多補充點位
            </button>
          )}
          <p>
            <a href="https://www.openstreetmap.org/copyright">
              © OpenStreetMap contributors · ODbL
            </a>
            {" · "}
            <time dateTime={data.version}>{data.version.slice(0, 10)}</time>
          </p>
        </>
      )}
    </section>
  );
}
