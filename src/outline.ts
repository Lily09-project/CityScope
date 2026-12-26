import type { Data, XY } from "./model.ts";
import type { NewTaipei } from "./twin.ts";

type Ring = XY[];
// Borders are whole metres, so storing steps between points is exact and halves the download.
function steps(ring: Ring) {
  let a = 0,
    b = 0;
  return ring.flatMap(([x, y]) => {
    const step = [x - a, y - b];
    [a, b] = [x, y];
    return step;
  });
}
function points(flat: number[]) {
  const ring: Ring = [];
  let x = 0,
    y = 0;
  for (let i = 0; i < flat.length; i += 2)
    ring.push([(x += flat[i]), (y += flat[i + 1])]);
  return ring;
}
const each = <A, B>(areas: Record<string, A[]>, change: (ring: A) => B) =>
  Object.fromEntries(
    Object.entries(areas).map(([name, rings]) => [name, rings.map(change)]),
  );
export function pack(data: Data | NewTaipei) {
  return {
    ...data,
    packed: 1,
    city: data.city.map(steps),
    areas: each(data.areas, steps),
    ...("unionCity" in data ? { unionCity: data.unionCity.map(steps) } : {}),
  };
}
export function unpack<T extends Data | NewTaipei>(
  file: T | ReturnType<typeof pack>,
): T {
  if (!("packed" in file)) return file as T;
  const { packed, ...rest } = file;
  if (packed !== 1) throw Error("邊界格式不符");
  return {
    ...rest,
    city: file.city.map(points),
    areas: each(file.areas, points),
    ...("unionCity" in file
      ? { unionCity: (file.unionCity as number[][]).map(points) }
      : {}),
  } as unknown as T;
}
