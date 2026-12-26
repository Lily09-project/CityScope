import "./minichart.css";

export type Line = {
  name: string;
  color: string;
  dash?: string;
  points: [number, number][];
};
// Lines on one pair of axes. A slider beside it moves the marker.
export function MiniChart({
  label,
  lines,
  x: [x0, x1],
  y: [y0, y1],
  marker,
  current,
  xText,
  yText,
  pick,
}: {
  label: string;
  lines: Line[];
  x: [number, number];
  y: [number, number];
  marker: { x: number; values: number[] };
  current?: number;
  xText: (n: number) => string;
  yText: (n: number) => string;
  pick: (x: number) => void;
}) {
  const px = (v: number) => (100 * (v - x0)) / (x1 - x0 || 1);
  const py = (v: number) => 100 - (100 * (v - y0)) / (y1 - y0 || 1);
  const point = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    pick(x0 + ((x1 - x0) * (e.clientX - box.left)) / box.width);
  };
  return (
    <div className="mini">
      <div className="miniY" aria-hidden="true">
        {[y1, (y0 + y1) / 2, y0].map((v) => (
          <span key={v} style={{ top: py(v) + "%" }}>
            {yText(v)}
          </span>
        ))}
      </div>
      <div
        className="miniPlot"
        role="img"
        aria-label={label}
        onPointerDown={point}
        onPointerMove={(e) => {
          if (e.pointerType === "mouse" || e.buttons) point(e);
        }}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          {[y0, (y0 + y1) / 2, y1].map((v) => (
            <path key={v} className="miniGrid" d={`M0 ${py(v)}H100`} />
          ))}
          {current !== undefined && (
            <path className="miniNow" d={`M${px(current)} 0V100`} />
          )}
          <path className="miniAt" d={`M${px(marker.x)} 0V100`} />
          {lines.map((l) => (
            <polyline
              key={l.name}
              points={l.points.map(([a, b]) => px(a) + "," + py(b)).join(" ")}
              style={{ stroke: l.color }}
              strokeDasharray={l.dash}
            />
          ))}
        </svg>
        {lines.map((l, i) => (
          <i
            key={l.name}
            style={{
              left: px(marker.x) + "%",
              top: py(marker.values[i]) + "%",
              background: l.color,
            }}
          />
        ))}
      </div>
      <div className="miniX" aria-hidden="true">
        <span>{xText(x0)}</span>
        <span>{xText(x1)}</span>
      </div>
    </div>
  );
}
