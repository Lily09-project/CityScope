import { combine, type NewTaipei } from "./twin.ts";
import { validateData, type Data } from "./model.ts";
import { unpack } from "./outline.ts";

declare global {
  interface Window {
    // Started by index.html while the script is still downloading.
    early?: { taipei: Promise<Data>; region: Promise<NewTaipei> };
  }
}
export type Snapshot = { data: Data; pending: boolean };
const get = (file: string) =>
  fetch(file, { signal: AbortSignal.timeout(25000) }).then((r) => {
    if (!r.ok) throw Error("下載失敗");
    return r.json();
  });
// Taipei is usable by itself. New Taipei follows, or is reported as missing.
export async function loadSnapshot(
  show: (snapshot: Snapshot) => void,
  source = window.early ?? {
    taipei: get(
      import.meta.env.PROD ? "./spatial/index.json" : "./taipei.json",
    ),
    region: get(
      import.meta.env.PROD ? "./spatial/newtaipei.json" : "./newtaipei.json",
    ),
  },
) {
  const region = Promise.resolve(source.region).catch(() => null);
  const taipei: Data = unpack(await source.taipei);
  validateData(taipei);
  let settled = false;
  const both = region.then((file) => {
    settled = true;
    if (file)
      try {
        return combine(taipei, unpack(file));
      } catch {
        console.warn("新北快照驗證失敗");
      }
    return taipei;
  });
  // One turn is enough to notice a download that has already finished.
  await Promise.race([both, new Promise((done) => setTimeout(done))]);
  if (!settled) show({ data: taipei, pending: true });
  show({ data: await both, pending: false });
}
