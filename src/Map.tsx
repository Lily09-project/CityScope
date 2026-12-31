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
  const [zoom, setZoom] = useState(15);
  const [box, setBox] = useState<L.LatLngBounds>();
  const [drawing, draw] = useState(false);
  const corner = useRef<L.LatLng | null>(null);
  const choosing = useRef(false);
  const measuring=useRef(false)
  const [measure,setMeasure]=useState<L.LatLng[]|null>(null)
  const [minutes,setMinutes]=useState(0)
  const [walkMessage,setWalkMessage]=useState("")
  const [heat, setHeat] = useState(false);
  const [tone,setTone]=useState("day")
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
    m.on("zoomend", () => setZoom(m.getZoom()));
    const rectangle = L.rectangle(m.getBounds(), {
      color: "#067c64",
      weight: 2,
      dashArray: "6 4",
      interactive: false,
    });
    m.on("click", (e) => {
      if(measuring.current){
        setMeasure(old=>old?.length===1?[old[0],e.latlng]:[e.latlng])
        return
      }
      if (!choosing.current) {
        pin.current([e.latlng.lng, e.latlng.lat]);
        return;
      }
      if (!corner.current) {
        corner.current = e.latlng;
        rectangle.setBounds(L.latLngBounds(e.latlng, e.latlng)).addTo(m);
        return;
      }
      setBox(L.latLngBounds(corner.current, e.latlng));
      rectangle.remove();
      corner.current = null;
      choosing.current = false;
      draw(false);
    });
    m.on("mousemove", (e) => {
      if (corner.current)
        rectangle.setBounds(L.latLngBounds(corner.current, e.latlng));
    });
    m.on("cancelbox", () => {
      corner.current = null;
      rectangle.remove();
    });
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
    if (zoom < 14) {
      for (const { dot } of dots.current.values()) dot.remove();
      dots.current.clear();
      const bins = new Map<string, Place[]>();
      const group = L.layerGroup().addTo(m);
      for (const p of shown) {
        const xy = m.project(coords(p.ll), zoom),
          key = Math.floor(xy.x / 62) + "," + Math.floor(xy.y / 62);
        const bucket = bins.get(key) ?? [];
        bucket.push(p);
        bins.set(key, bucket);
      }
      for (const bucket of bins.values()) {
        const center = L.latLngBounds(
          bucket.map((p) => coords(p.ll)),
        ).getCenter();
        L.marker(center, {
          keyboard: false,
          title: bucket.length + " 個設施，按一下放大",
          icon: L.divIcon({
            className: "facilityCluster",
            html: String(bucket.length),
            iconSize: [36, 36],
          }),
        })
          .addTo(group)
          .on("click", () =>
            choosing.current
              ? m.fire("click", { latlng: center })
              : m.setView(center, 14),
          );
      }
      return () => {
        group.remove();
      };
    }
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
            if (choosing.current) m.fire("click", { latlng: e.latlng });
            else pick.current(p);
          })
          .addTo(m);
        dot.options.bubblingMouseEvents = false;
        dots.current.set(p.id, { kind, dot });
      },
    );
  }, [layers, points, zoom]);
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
      marker.on("click", () =>
        choosing.current
          ? map.current!.fire("click", { latlng: marker.getLatLng() })
          : pick.current(p),
      );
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
  useEffect(() => {
    if (!box) return;
    const area = L.rectangle(box, {
      interactive: false,
      color: "#078365",
      weight: 2,
      dashArray: "6 4",
    }).addTo(map.current!);
    return () => {
      area.remove();
    };
  }, [box]);
  useEffect(()=>{
    if(!measure)return
    const layer=L.layerGroup().addTo(map.current!)
    for(const p of measure)L.circleMarker(p,{radius:6,color:"#723483",fillOpacity:1,interactive:false}).addTo(layer)
    if(measure.length===2)L.polyline(measure,{color:"#723483",weight:4,dashArray:"6 4",interactive:false}).addTo(layer)
    return ()=>{layer.remove()}
  },[measure])
  useEffect(()=>{
    if(!minutes){setWalkMessage("");return}
    let active=true
    const layer=L.layerGroup().addTo(map.current!)
    setWalkMessage("計算步行路網…")
    void import("./walk.ts").then(m=>m.loadWalk()).then(graph=>{
      if(!active)return
      const cells=graph.from(selected.ll)?.grid().filter(c=>c.seconds<=minutes*60)??[]
      for(const cell of cells)L.circleMarker(coords(cell.ll),{radius:6,fillOpacity:.75,weight:1,color:"#fff",fillColor:cell.seconds<=300?"#087c67":cell.seconds<=600?"#315ab3":"#954097",interactive:false}).addTo(layer)
      setWalkMessage(cells.length?minutes+" 分鐘內 "+cells.length+" 格 · 綠 ≤5、藍 ≤10、紫 ≤15 分":"試辦路網內無可達格心")
    }).catch(()=>{if(active)setWalkMessage("無法讀取步行路網")})
    return ()=>{active=false;layer.remove()}
  },[selected,minutes])
  const matches = box
    ? points.filter(
        (p) =>
          p.kind !== "pin" &&
          layers.includes(p.kind) &&
          box.contains(coords(p.ll)),
      )
    : [];
  function cancel() {
    map.current!.fire("cancelbox");
    draw(false);
    choosing.current = false;
    setBox(undefined);
  }
  return (
    <section id="map-panel" className="mapwrap" aria-label="生活圈地圖">
      <div
        ref={container}
        className="map" data-tone={tone}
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

            <label>底圖配色<select value={tone} onChange={e=>setTone(e.target.value)}><option value="day">日間</option><option value="night">夜間</option><option value="bold">高對比</option></select></label>
            <label>
              <input
                type="checkbox"
                checked={heat}
                onChange={(e) => setHeat(e.target.checked)}
              />
              機能熱力圖
            </label>
            <label>步行生活圈<select id="walkArea" value={minutes} onChange={e=>setMinutes(+e.target.value)}><option value={0}>關閉</option>{[5,10,15].map(n=><option key={n} value={n}>{n} 分鐘</option>)}</select></label>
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
      <div className="boxSearch">
        <button
          aria-pressed={drawing}
          onClick={() => {
            measuring.current=false;setMeasure(null)
            cancel();
            if (!drawing && !box) {
              draw(true);
              choosing.current = true;
              setOptions(false);
            }
          }}
        >
          {drawing ? "取消框選" : box ? "清除範圍" : "框選"}
        </button>
        <button id="ruler" aria-pressed={!!measure} onClick={()=>{cancel();measuring.current=!measure;setMeasure(measure?null:[])}}>{measure?"結束量距":"量距"}</button>
        {measure&&<div role="status">{measure.length===2?"直線 "+Math.round(measure[0].distanceTo(measure[1]))+" 公尺":measure.length?"請點終點":"請點起點"}</div>}
        {drawing && (
          <div>
            點選兩個對角
            <br />
            <button
              onClick={() => {
                cancel();
                setBox(map.current!.getBounds());
              }}
            >
              使用目前視野
            </button>
          </div>
        )}
        {box && (
          <div>
            <b>勾選圖層 · {matches.length} 處</b>
            {matches.slice(0, 80).map((p) => (
              <button key={p.id} onClick={() => onSelect(p)}>
                {p.name}
              </button>
            ))}
            {matches.length > 80 && <small>列出前 80 處，可縮小範圍。</small>}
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
        {minutes>0&&<span role="status" id="walkResult">{walkMessage}</span>}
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
