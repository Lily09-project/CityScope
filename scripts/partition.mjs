import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { partition, base } from "../src/tiles.ts";
import { validateData } from "../src/model.ts";
import { pack, unpack } from "../src/outline.ts";
const data = JSON.parse(readFileSync("dist/taipei.json", "utf8"));
validateData(data);
const { index, files } = await partition(data);
validateData(index);
const dir = "dist/" + base(data.revision);
mkdirSync(dir, { recursive: true });
for (const [id, text] of files) writeFileSync(dir + id + ".json", text);
// Pages opened before a release still ask for this file in this format.
writeFileSync("dist/spatial/index.json", JSON.stringify(index));
const region = JSON.parse(readFileSync("dist/newtaipei.json", "utf8"));
for (const [name, source] of [
  ["taipei", index],
  ["newtaipei", region],
]) {
  const text = JSON.stringify(pack(source));
  assert.deepEqual(unpack(JSON.parse(text)), source);
  writeFileSync("dist/spatial/" + name + ".json", text);
}
console.log("餐飲分區", files.size, "版次", data.revision);

import { shard } from "../src/corridor.ts";
const walk = JSON.parse(readFileSync("dist/walk.json", "utf8")).version;
for (const city of ["a", "f"])
  writeFileSync(
    "dist/metro-" + city + ".json",
    JSON.stringify(shard(city, walk)),
  );
