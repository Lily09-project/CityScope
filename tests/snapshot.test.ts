import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pack, unpack } from "../src/outline.ts";
import { loadSnapshot, type Snapshot } from "../src/snapshot.ts";
import type { Data } from "../src/model.ts";
import type { NewTaipei } from "../src/twin.ts";

const read = (name: string) =>
  JSON.parse(readFileSync("public/" + name + ".json", "utf8"));
const taipei: Data = read("taipei"),
  region: NewTaipei = read("newtaipei");
const wire = (data: Data | NewTaipei) => JSON.parse(JSON.stringify(pack(data)));

test("borders survive packing unchanged and take less than two thirds", () => {
  for (const data of [taipei, region]) {
    assert.deepEqual(unpack(wire(data)), data);
    assert.equal(unpack(data), data);
  }
  const size = (d: unknown) => JSON.stringify(d).length;
  assert(size(pack(region)) < size(region) * 0.66);
  assert.throws(() => unpack({ ...wire(region), packed: 2 }));
});

test("Taipei is shown first and New Taipei is added once", async () => {
  const seen: Snapshot[] = [];
  let arrive = (_: NewTaipei) => {};
  const late = new Promise<NewTaipei>((resolve) => (arrive = resolve));
  const done = loadSnapshot((s) => seen.push(s), {
    taipei: Promise.resolve(wire(taipei)),
    region: late,
  });
  // A busy computer may need longer than a fixed wait.
  for (let i = 0; i < 1000 && !seen.length; i++)
    await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(
    seen.map((s) => [s.pending, !!s.data.extension]),
    [[true, false]],
  );
  arrive(wire(region));
  await done;
  assert.deepEqual(
    seen.map((s) => [s.pending, !!s.data.extension]),
    [
      [true, false],
      [false, true],
    ],
  );
  assert.equal(seen[1].data.foodManifest, seen[0].data.foodManifest);
});

test("both cities arrive together, or New Taipei is missing or broken", async () => {
  const load = async (second: Promise<NewTaipei>) => {
    const seen: Snapshot[] = [];
    await loadSnapshot((s) => seen.push(s), {
      taipei: Promise.resolve(wire(taipei)),
      region: second,
    });
    return seen.at(-1)!;
  };
  assert((await load(Promise.resolve(wire(region)))).data.extension);
  for (const bad of [
    Promise.reject(Error("offline")),
    Promise.resolve({ schema: 9 } as unknown as NewTaipei),
    Promise.resolve({ ...wire(region), schema: 9 }),
  ]) {
    const last = await load(bad);
    assert.deepEqual([last.pending, last.data.extension], [false, undefined]);
  }
  await assert.rejects(
    loadSnapshot(() => assert.fail(), {
      taipei: Promise.reject(Error("offline")),
      region: Promise.resolve(region),
    }),
  );
});
