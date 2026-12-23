import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Layers, Minus, Plus, LocateFixed } from "lucide-react";
import { unproject, labels, kinds } from "./model.ts";
import type { Place, Data, XY, Kind } from "./model.ts";
export const palette = ["#1463cf", "#ec8250", "#8964ce", "#188a7a"];
export const tint = ["#2871cc", "#db8c28", "#27845b"];
const coords = ([x, y]: XY): XY => [y, x];
export function MapPanel({
  data,
  points,
  selected,
  places,
  onSelect,
  onPin,
}: {
  data: Data;
  points: Place[];
  selected: Place;
  places: Place[];
  onSelect: (p: Place) => void;
  onPin: (ll: XY) => void;
}) {
  const container = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null);
  const [layers, setLayers] = useState<Kind[]>(["metro", "parks"]);
  const [street, setStreet] = useState(true);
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
    for (const [area, rings] of Object.entries(data.areas)) {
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
        .addTo(m)
        .bindTooltip(area);
    }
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
  useEffect(() => {
    if (!street || selected.kind === "pin") return;
    const layer = L.tileLayer(
      "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        attribution:
          '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
        maxZoom: 19,
      },
    ).addTo(map.current!);
    return () => {
      layer.remove();
    };
  }, [street, selected.kind]);
  useEffect(() => {
    const m = map.current!;
    const group = L.layerGroup().addTo(m);
    for (const p of points) {
      if (p.kind === "pin" || !layers.includes(p.kind)) continue;
      const dot = L.circleMarker(coords(p.ll), {
        radius: 5,
        color: "white",
        weight: 1.6,
        fillColor: tint[kinds.indexOf(p.kind)],
        fillOpacity: 0.94,
      });
      const node = document.createElement("span");
      node.textContent = p.name;
      dot
        .bindTooltip(node)
        .on("click", (e) => {
          L.DomEvent.stopPropagation(e.originalEvent);
          pick.current(p);
        })
        .addTo(group);
      dot.options.bubblingMouseEvents = false;
    }
    return () => {
      group.remove();
    };
  }, [layers, points]);
  useEffect(() => {
    const group = L.layerGroup().addTo(map.current!);
    L.circle(coords(selected.ll), {
      radius: 500,
      weight: 2,
      dashArray: "6 5",
      color: "#1463cf",
      fillOpacity: 0.105,
      interactive: false,
    }).addTo(group);
    places.forEach((p, i) => {
      const marker = L.marker(coords(p.ll), {
        title: p.name,
        icon: L.divIcon({
          html:
            '<b style="background:' +
            palette[i] +
            '">' +
            String.fromCharCode(65 + i) +
            "</b>",
          className: "pin " + (selected.id === p.id ? "active" : ""),
          iconSize: [34, 42],
          iconAnchor: [17, 40],
        }),
      });
      marker.on("click", () => pick.current(p));
      marker.addTo(group);
      const icon = marker.getElement()!;
      icon.setAttribute(
        "aria-label",
        String.fromCharCode(65 + i) + " " + p.name,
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
  }, [selected, places]);
  useEffect(() => {
    map.current!.panTo(coords(selected.ll), { animate: false });
  }, [selected]);
  return (
    <section id="map-panel" className="mapwrap" aria-label="生活圈地圖">
      <div
        ref={container}
        className="map"
        role="region"
        aria-label="臺北市生活圈地圖，方向鍵移動，Enter 加入中心點"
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
          圖層
        </button>
        {options && (
          <div
            className="layerBox"
            id="layer-options"
            role="group"
            aria-label="顯示圖層"
          >
            {kinds.map((k, i) => (
              <label key={k}>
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
            ))}
            <label>
              <input
                type="checkbox"
                checked={street}
                onChange={() => setStreet(!street)}
              />
              OSM 街道底圖 {selected.kind === "pin" ? "（私人落點時暫停）" : ""}
            </label>
            <small>開啟後向 OSM 請求可見區域圖磚</small>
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
          500 m
        </span>
      </div>
    </section>
  );
}
