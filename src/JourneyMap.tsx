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
  highlights,
}: {
  graph: Walk;
  origin: Point;
  dest: Point;
  cells: WalkCell[];
  result: Result | string;
  select: (c: WalkCell) => void;
  highlights?: {
    eligible: Set<number>;
    homes: (Point | null)[];
    destinations: Point[];
  };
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
    const markers = highlights
      ? [
          ...highlights.homes.flatMap((p, i) =>
            p
              ? [
                  {
                    ll: p.ll,
                    label: "ABCD"[i],
                    title: "住所 " + "ABCD"[i] + " " + p.name,
                    arrival: false,
                    active: p.id === origin.id,
                  },
                ]
              : [],
          ),
          ...highlights.destinations.map((p, i) => ({
            ll: p.ll,
            label: String(i + 1),
            title: "工作地點 " + (i + 1) + " " + p.name,
            arrival: true,
            active: p.id === dest.id,
          })),
          ...(dest.id === "cell"
            ? [
                {
                  ll: dest.ll,
                  label: "終",
                  title: "所選格心",
                  arrival: true,
                  active: true,
                },
              ]
            : []),
        ]
      : [origin, dest].map((p, i) => ({
          ll: p.ll,
          label: i ? "終" : "起",
          title: i ? "目的地" : "出發點",
          arrival: !!i,
          active: false,
        }));
    const grouped = new Map<string, typeof markers>();
    for (const [i, marker] of markers.entries()) {
      const key = highlights ? marker.ll.join(",") : String(i);
      const same = grouped.get(key) ?? [];
      same.push(marker);
      grouped.set(key, same);
    }
    for (const same of grouped.values()) {
      const ll = lat(same[0].ll);
      if (highlights) segments.push(ll);
      const title = same.map((m) => m.title).join("、");
      const label = same.map((m) => m.label).join("·");
      const width = Math.max(30, label.length * 9 + 10);
      const pin = L.marker(ll, {
        title,
        alt: title,
        keyboard: !highlights,
        interactive: !highlights,
        icon: L.divIcon({
          className:
            "tripPin" +
            (same.some(
              (m) =>
                !m.arrival && highlights?.eligible.has("ABCD".indexOf(m.label)),
            )
              ? " jointPin"
              : "") +
            (same.every((m) => m.arrival) ? " arrival" : "") +
            (same.some((m) => m.active) ? " active" : ""),
          iconSize: [width, 30],
          html: label,
        }),
      }).addTo(m);
      pin.getElement()?.setAttribute("aria-label", title);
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
  }, [origin, dest, cells, result, graph, highlights]);
  return (
    <div
      className="journeyMap"
      ref={el}
      aria-label="步行路徑與可達格心，詳細資訊見行程與可達格清單"
    />
  );
}
