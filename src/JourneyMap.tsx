import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { unproject } from "./model.ts";
import type { Walk, WalkCell } from "./walk.ts";
import type { XY } from "./model.ts";
import type { Point, Result } from "./commuting.ts";
import { transitStops } from "./transit.ts";
const lat = ([x, y]: XY): XY => [y, x];
const colors = ["#0a7161", "#1c8aaf", "#4977ce", "#8660b9"];
// Render once from the verified local graph. No location-dependent tile requests.
const backgrounds = new WeakMap<
  Walk,
  { url: string; bounds: L.LatLngBounds }
>();
function roads(graph: Walk) {
  const prev = backgrounds.get(graph);
  if (prev) return prev;
  const canvas = document.createElement("canvas");
  canvas.width = 2300;
  canvas.height = 1400;
  const ctx = canvas.getContext("2d")!;
  const bounds = L.latLngBounds([25.003, 121.45], [25.055, 121.545]);
  const cache = new Map<XY, XY>();
  function pixel(xy: XY): XY {
    let pt = cache.get(xy);
    if (!pt) {
      const [x, y] = unproject(xy);
      pt = [((x - 121.45) * 2300) / 0.095, ((25.055 - y) * 1400) / 0.052];
      cache.set(xy, pt);
    }
    return pt;
  }
  ctx.fillStyle = "#f1f4ee";
  ctx.fillRect(0, 0, 2300, 1400);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#bccacf";
  ctx.beginPath();
  graph.streets((a, b) => {
    ctx.moveTo(...pixel(a));
    ctx.lineTo(...pixel(b));
  });
  ctx.stroke();
  const bg = { url: canvas.toDataURL(), bounds };
  backgrounds.set(graph, bg);
  return bg;
}
export default function JourneyMap({
  graph,
  origin,
  dest,
  cells,
  result,
  select,
}: {
  graph: Walk;
  origin: Point;
  dest: Point;
  cells: WalkCell[];
  result: Result | string;
  select: (c: WalkCell) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const pick = useRef(select);
  pick.current = select;
  useEffect(() => {
    const m = L.map(el.current!, {
      attributionControl: false,
      zoomAnimation: false,
      fadeAnimation: false,
      markerZoomAnimation: false,
      scrollWheelZoom: false,
      minZoom: 9,
      zoomSnap: 0.1,
      maxZoom: 18,
    });
    const bg = roads(graph);
    L.imageOverlay(bg.url, bg.bounds, {
      pane: "tilePane",
      interactive: false,
    }).addTo(m);
    const segments = [lat(origin.ll), lat(dest.ll)];
    for (const cell of cells) {
      const c = colors[Math.max(0, Math.ceil(cell.seconds / 900) - 1)];
      const text = document.createElement("span");
      text.textContent =
        "格心 " +
        Math.floor(cell.seconds / 60) +
        " 分 " +
        (cell.seconds % 60) +
        " 秒";
      L.circleMarker(lat(cell.ll), {
        radius: 5,
        stroke: true,
        color: "#fff",
        weight: 1,
        fillColor: c,
        fillOpacity: 0.83,
      })
        .bindTooltip(text)
        .on("click", () => pick.current(cell))
        .addTo(m);
    }
    for (const s of transitStops) {
      const label = document.createElement("span");
      label.textContent = s.name;
      L.circleMarker(lat(s.ll), {
        radius: 3,
        color: "#24405c",
        fillColor: "white",
        fillOpacity: 1,
        weight: 2,
      })
        .bindTooltip(label)
        .addTo(m);
    }
    if (typeof result !== "string") {
      for (const r of result.paths) {
        const ll = r.line.map(lat);
        segments.push(...ll);
        L.polyline(ll, {
          color: "#103d64",
          weight: 4,
          interactive: false,
        }).addTo(m);
      }
      if (result.legs.some((l) => l.kind === "ride")) {
        const boarding =
          result.paths.find((p) => p.via === result.start)?.line.at(-1) ??
          result.start;
        L.polyline([lat(boarding), lat(result.end)], {
          color: "#c85a15",
          weight: 4,
          dashArray: "6 6",
          interactive: false,
        }).addTo(m);
      }
    }
    for (const [i, ll] of [origin.ll, dest.ll].entries()) {
      L.marker(lat(ll), {
        title: i ? "目的地" : "出發點",
        icon: L.divIcon({
          className: "tripPin" + (i ? " arrival" : ""),
          iconSize: [30, 30],
          html: i ? "終" : "起",
        }),
      }).addTo(m);
    }
    function fit() {
      m.invalidateSize();
      m.fitBounds(
        L.latLngBounds([...segments, ...cells.map((c) => lat(c.ll))]),
        { padding: [18, 18], maxZoom: 15, animate: false },
      );
    }
    fit();
    const resize = new ResizeObserver(fit);
    resize.observe(el.current!);
    return () => {
      resize.disconnect();
      m.remove();
    };
  }, [origin, dest, cells, result, graph]);
  return (
    <div
      className="journeyMap"
      ref={el}
      aria-label="步行路徑與可達格心，詳細資訊見行程與可達格清單"
    />
  );
}
