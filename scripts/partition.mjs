import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { partition, base } from "../src/tiles.ts";
import { validateData } from "../src/model.ts";
const data = JSON.parse(readFileSync("dist/taipei.json", "utf8"));
validateData(data);
const { index, files } = await partition(data);
validateData(index);
const dir = "dist/" + base(data.revision);
mkdirSync(dir, { recursive: true });
for (const [id, text] of files) writeFileSync(dir + id + ".json", text);
writeFileSync("dist/spatial/index.json", JSON.stringify(index));
console.log("餐飲分區", files.size, "版次", data.revision);

import { shard } from "../src/corridor.ts";
const walk = JSON.parse(readFileSync("dist/walk.json", "utf8")).version;
for (const city of ["a", "f"])
  writeFileSync(
    "dist/metro-" + city + ".json",
    JSON.stringify(shard(city, walk)),
  );
