import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Layers, Minus, Plus, LocateFixed } from "lucide-react";
import { unproject, labels, kinds } from "./model.ts";
import type { Place, Data, XY, Kind } from "./model.ts";
import { palette } from "./palette.ts";
export const tint = ["#2871cc", "#db8c28", "#27845b"];
const coords = ([x, y]: XY): XY => [y, x];
// Long lists are drawn in slices so taps and scrolling keep working.
function inSlices<T>(items: T[], size: number, draw: (item: T) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined,
    next = 0;
  const step = () => {
    for (const item of items.slice(next, (next += size))) draw(item);
    if (next < items.length) timer = setTimeout(step);
  };
  step();
  return () => clearTimeout(timer);
}
export default function MapPanel({
  data,
  points,
  selected,
  favorites,
  places,
  onSelect,
  onPin,
  radius = 500,
}: {
  data: Data;
  points: Place[];
  favorites: Place[];
  selected: Place;
  places: Place[];
  onSelect: (p: Place) => void;
  onPin: (ll: XY) => void;
  radius?: number;
}) {
  const container = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null);
  const [layers, setLayers] = useState<Kind[]>(["metro", "parks"]);
  const [heat, setHeat] = useState(false);
  const [street, setStreet] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [opacity, setOpacity] = useState({
    metro: 94,
    bike: 94,
    parks: 94,
    street: 100,
  });
  const shade = useRef(opacity);
  shade.current = opacity;
  const dots = useRef(new Map<string, { kind: Kind; dot: L.CircleMarker }>());
  const borders = useRef(new Set<string>());
  const tile = useRef<L.TileLayer | null>(null);
  const [options, setOptions] = useState(false);
  const layerButton = useRef<HTMLButtonElement>(null);
  const pin = useRef(onPin);
  pin.current = onPin;
  const pick = useRef(onSelect);
  pick.current = onSelect;
  useEffect(() => {
    // Leaflet 1.9.4 can leave an older RAF queued after a synchronous redraw.
    // Scope the guard to this renderer and retire it before releasing its context.
    let disposed = false;
    const renderer = L.canvas() as L.Canvas & { _redraw(): void };
    const redraw = renderer._redraw.bind(renderer);
    renderer._redraw = () => {
      if (!disposed) redraw();
    };
    const m = L.map(container.current!, {
      zoomControl: false,
      renderer,
      minZoom: 11,
      maxZoom: 18,
      attributionControl: false,
    }).setView(coords(selected.ll), 15);
    map.current = m;
    L.control.attribution({ prefix: false }).addTo(m);
    L.control.scale({ imperial: false }).addTo(m);
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === "Enter" && event.target === container.current) {
        const center = m.getCenter();
        pin.current([center.lng, center.lat]);
        event.preventDefault();
      }
    };
    container.current!.addEventListener("keydown", keyboard);
    m.on("click", (e) => pin.current([e.latlng.lng, e.latlng.lat]));
    const obs = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width) m.invalidateSize({ animate: false });
    });
    obs.observe(container.current!);
    return () => {
      m.getContainer().removeEventListener("keydown", keyboard);
      obs.disconnect();
      disposed = true;
      m.remove();
    };
  }, []);
  useEffect(
    () =>
      inSlices(
        Object.entries(data.areas).filter(
          ([area]) => !borders.current.has(area),
        ),
        3,
        ([area, rings]) => {
          borders.current.add(area);
          L.polygon(
            rings.map((r) => r.map((pt) => coords(unproject(pt)))),
            {
              color: "#607e99",
              weight: 1,
              dashArray: "4,5",
              fillOpacity: 0.025,
              interactive: false,
            },
          )
            .addTo(map.current!)
            .bindTooltip(area);
        },
      ),
    [data],
  );
  useEffect(() => {
    setUnavailable(false);
    if (!street || selected.kind === "pin") return;
    const layer = L.tileLayer(
      "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        attribution:
          '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
        maxZoom: 19,
      },
    )
      .on("tileerror", () => setUnavailable(true))
      .addTo(map.current!);
    tile.current = layer;
    return () => {
      layer.off("tileerror");
      tile.current = null;
      layer.remove();
    };
  }, [street, selected.kind, attempt]);
  useEffect(() => {
    const m = map.current!;
    const shown = points.filter(
      (p) => p.kind !== "pin" && layers.includes(p.kind),
    );
    const ids = new Set(shown.map((p) => p.id));
    for (const [id, { dot }] of dots.current)
      if (!ids.has(id)) {
        dot.remove();
        dots.current.delete(id);
      }
    return inSlices(
      shown.filter((p) => !dots.current.has(p.id)),
      150,
      (p) => {
        const kind = p.kind as Kind,
          alpha = shade.current[kind] / 100;
        const node = document.createElement("span");
        node.textContent = p.name;
        const dot = L.circleMarker(coords(p.ll), {
          radius: 5,
          color: "white",
          weight: 1.6,
          fillColor: tint[kinds.indexOf(kind)],
          opacity: alpha,
          fillOpacity: alpha,
        })
          .bindTooltip(node)
          .on("click", (e) => {
            L.DomEvent.stopPropagation(e.originalEvent);
            pick.current(p);
          })
          .addTo(m);
        dot.options.bubblingMouseEvents = false;
        dots.current.set(p.id, { kind, dot });
      },
    );
  }, [layers, points]);
  useEffect(() => {
    for (const { kind, dot } of dots.current.values()) {
      const alpha = opacity[kind] / 100;
      if (dot.options.fillOpacity !== alpha)
        dot.setStyle({ opacity: alpha, fillOpacity: alpha });
    }
    tile.current?.setOpacity(opacity.street / 100);
  }, [opacity, layers, points, street, selected.kind]);
  function slider(kind: Kind | "street", label: string) {
    return (
      <label className="alpha">
        <input
          aria-label={label + "不透明度"}
          type="range"
          min="10"
          max="100"
          value={opacity[kind]}
          onChange={(e) => {
            const value = Number(e.target.value);
            setOpacity((prev) => ({ ...prev, [kind]: value }));
          }}
        />
        <output>{opacity[kind]}%</output>
      </label>
    );
  }
  useEffect(() => {
    const group = L.layerGroup().addTo(map.current!);
    L.circle(coords(selected.ll), {
      radius,
      weight: 2,
      dashArray: "6 5",
      color: "#1463cf",
      fillOpacity: 0.105,
      interactive: false,
    }).addTo(group);
    places.forEach((p, i) => {
      const saved = favorites.some((f) => f.id === p.id);
      const marker = L.marker(coords(p.ll), {
        title: p.name,
        icon: L.divIcon({
          html:
            '<b style="background:' +
            palette[i] +
            '">' +
            String.fromCharCode(65 + i) +
            "</b>",
          className:
            "pin " +
            (saved ? "savedPin " : "") +
            (selected.id === p.id ? "active" : ""),
          iconSize: [34, 42],
          iconAnchor: [17, 40],
        }),
      });
      marker.on("click", () => pick.current(p));
      marker.addTo(group);
      const icon = marker.getElement()!;
      icon.setAttribute(
        "aria-label",
        String.fromCharCode(65 + i) + " " + p.name + (saved ? " 已收藏" : ""),
      );
      icon.setAttribute("aria-pressed", String(selected.id === p.id));
      icon.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        event.stopPropagation();
        pick.current(p);
        container.current?.focus({ preventScroll: true });
      });
    });
    return () => {
      group.remove();
    };
  }, [selected, places, radius, favorites]);
  useEffect(() => {
    map.current!.panTo(coords(selected.ll), { animate: false });
  }, [selected]);
  useEffect(() => {
    if (!heat) return;
    const m = map.current!,
      group = L.layerGroup().addTo(m);
    const bins = new Map<string, { x: number; y: number; n: number }>();
    for (const p of points) {
      if (p.kind === "pin" || !layers.includes(p.kind)) continue;
      const x = Math.floor(p.ll[0] * 200) / 200,
        y = Math.floor(p.ll[1] * 200) / 200;
      const id = x + "," + y;
      const cell = bins.get(id) ?? { x, y, n: 0 };
      cell.n++;
      bins.set(id, cell);
    }
    for (const { x, y, n } of bins.values()) {
      L.rectangle(
        [
          [y, x],
          [y + 0.005, x + 0.005],
        ],
        {
          stroke: false,
          interactive: false,
          fillOpacity: 0.42,
          fillColor: n >= 6 ? "#dc4840" : n >= 3 ? "#ffad12" : "#46b5a5",
        },
      )
        .addTo(group)
        .bringToBack();
    }
    return () => {
      group.remove();
    };
  }, [points, heat, layers]);
  return (
    <section id="map-panel" className="mapwrap" aria-label="生活圈地圖">
      <div
        ref={container}
        className="map"
        role="region"
        aria-label={
          (data.extension ? "雙北" : "臺北市") +
          "生活圈地圖，方向鍵移動，Enter 加入中心點"
        }
      />
      <div
        className="mapbar"
        onKeyDown={(e) => {
          if (e.key === "Escape" && options) {
            setOptions(false);
            layerButton.current?.focus();
          }
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setOptions(false);
        }}
      >
        <button
          ref={layerButton}
          aria-controls={options ? "layer-options" : undefined}
          onClick={() => setOptions(!options)}
          aria-expanded={options}
        >
          <Layers />
          圖層{unavailable ? " · 底圖不全" : ""}
        </button>
        {options && (
          <div
            className="layerBox"
            id="layer-options"
            role="group"
            aria-label="顯示圖層"
          >
            <label>
              <input
                type="checkbox"
                checked={heat}
                onChange={(e) => setHeat(e.target.checked)}
              />
              機能熱力圖
            </label>
            {heat && (
              <small>
                每格 0.005°，統計勾選圖層的公開點位，空白可能缺資料。
              </small>
            )}
            {kinds.map((k, i) => (
              <div key={k}>
                <label>
                  <input
                    type="checkbox"
                    checked={layers.includes(k)}
                    onChange={() =>
                      setLayers(
                        layers.includes(k)
                          ? layers.filter((l) => l !== k)
                          : [...layers, k],
                      )
                    }
                  />
                  {labels[i + 1]}
                </label>
                {layers.includes(k) && slider(k, labels[i + 1])}
              </div>
            ))}
            <label>
              <input
                type="checkbox"
                checked={street}
                onChange={() => setStreet(!street)}
              />
              OSM 街道底圖 {selected.kind === "pin" ? "（私人落點時暫停）" : ""}
            </label>
            {street && selected.kind !== "pin" && slider("street", "街道底圖")}
            <small>開啟後向 OSM 請求可見區域圖磚</small>
            {unavailable && street && selected.kind !== "pin" && (
              <button onClick={() => setAttempt((n) => n + 1)}>
                重試街道底圖
              </button>
            )}
          </div>
        )}
      </div>
      <div className="mapbuttons">
        <button
          aria-label="回到選取點"
          onClick={() => map.current!.setView(coords(selected.ll), 15)}
        >
          <LocateFixed />
        </button>
        <button
          aria-label="加入地圖中心"
          title="加入地圖中心"
          onClick={() => {
            const p = map.current!.getCenter();
            onPin([p.lng, p.lat]);
          }}
        >
          ◎
        </button>
        <button aria-label="放大" onClick={() => map.current!.zoomIn()}>
          <Plus />
        </button>
        <button aria-label="縮小" onClick={() => map.current!.zoomOut()}>
          <Minus />
        </button>
      </div>
      <div className="key">
        {heat && <span>每格點數 · 青 1–2　橙 3–5　紅 6+</span>}
        {kinds.map(
          (k, i) =>
            layers.includes(k) && (
              <span key={k}>
                <i style={{ background: tint[i] }} />
                {labels[i + 1]}
              </span>
            ),
        )}
        <span>
          <i className="radius" />
          {radius} m
        </span>
      </div>
    </section>
  );
}
