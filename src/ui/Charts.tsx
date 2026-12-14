import { useEffect, useRef, useState } from 'react';

export type Series = { name: string; color: string; pts: [number, number][]; dash?: boolean; width?: number; dots?: boolean };
type Props = {
  series: Series[];
  xLog?: boolean;
  xLabel: string;
  yLabel: string;
  height?: number;
  xFmt?: (x: number) => string;
  yFmt?: (y: number) => string;
  yDomain?: [number, number];
  xDomain?: [number, number];
  vlines?: { x: number; label: string; color: string }[];
  hlines?: { y: number; label: string; color: string }[];
  square?: boolean;
};

function niceTicks(a: number, b: number, n = 5) {
  const span = b - a || 1;
  const step0 = span / n;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= n) ?? mag * 10;
  const out: number[] = [];
  for (let v = Math.ceil(a / step) * step; v <= b + 1e-9; v += step) out.push(+v.toPrecision(10));
  return out;
}

export function LineChart(p: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(480);
  useEffect(() => {
    const ro = new ResizeObserver(() => ref.current && setW(ref.current.clientWidth));
    if (ref.current) ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  const H = p.height ?? 220, M = { l: 52, r: 14, t: 12, b: 38 };
  const all = p.series.flatMap((s) => s.pts).filter(([x, y]) => isFinite(x) && isFinite(y));
  let [x0, x1] = p.xDomain ?? [Math.min(...all.map((d) => d[0])), Math.max(...all.map((d) => d[0]))];
  let [y0, y1] = p.yDomain ?? [Math.min(...all.map((d) => d[1])), Math.max(...all.map((d) => d[1]))];
  if (!isFinite(x0) || !isFinite(x1)) [x0, x1] = [p.xLog ? 1 : 0, p.xLog ? 10 : 1];
  if (!isFinite(y0) || !isFinite(y1)) [y0, y1] = [0, 1];
  if (y1 - y0 < 1e-9) [y0, y1] = [y0 - 1, y1 + 1];
  if (!p.yDomain) {
    const pad = (y1 - y0) * 0.08;
    y0 -= pad;
    y1 += pad;
  }
  const lx = (x: number) => (p.xLog ? Math.log10(x) : x);
  const iw = w - M.l - M.r, ih = H - M.t - M.b;
  const X = (x: number) => M.l + ((lx(x) - lx(x0)) / (lx(x1) - lx(x0) || 1)) * iw;
  const Y = (y: number) => M.t + (1 - (y - y0) / (y1 - y0)) * ih;
  const xt = p.xLog ? Array.from({ length: Math.floor(Math.log10(x1)) - Math.ceil(Math.log10(x0)) + 1 }, (_, i) => 10 ** (Math.ceil(Math.log10(x0)) + i)) : niceTicks(x0, x1);
  const yt = niceTicks(y0, y1, 5);
  const fx = p.xFmt ?? ((x: number) => String(x)), fy = p.yFmt ?? ((y: number) => String(+y.toPrecision(3)));
  const path = (pts: [number, number][]) => {
    let d = '', pen = false;
    for (const [x, y] of pts) {
      if (!isFinite(x) || !isFinite(y)) {
        pen = false;
        continue;
      }
      d += `${pen ? 'L' : 'M'}${X(x).toFixed(1)},${Math.max(M.t - 4, Math.min(H - M.b + 4, Y(y))).toFixed(1)}`;
      pen = true;
    }
    return d;
  };
  return (
    <div ref={ref} className="chart">
      <svg width={w} height={H} role="img" aria-label={`${p.yLabel} versus ${p.xLabel}`}>
        {yt.map((t) => (
          <g key={`y${t}`}>
            <line x1={M.l} x2={w - M.r} y1={Y(t)} y2={Y(t)} className="grid" />
            <text x={M.l - 6} y={Y(t) + 4} textAnchor="end" className="tick">{fy(t)}</text>
          </g>
        ))}
        {xt.map((t) => (
          <g key={`x${t}`}>
            <line y1={M.t} y2={H - M.b} x1={X(t)} x2={X(t)} className="grid" />
            <text x={X(t)} y={H - M.b + 15} textAnchor="middle" className="tick">{fx(t)}</text>
          </g>
        ))}
        {p.hlines?.map((h) => (
          <g key={h.label}>
            <line x1={M.l} x2={w - M.r} y1={Y(h.y)} y2={Y(h.y)} stroke={h.color} strokeDasharray="3 3" />
            <text x={w - M.r - 4} y={Y(h.y) - 4} textAnchor="end" className="ann" fill={h.color}>{h.label}</text>
          </g>
        ))}
        {p.vlines?.filter((v) => v.x >= x0 && v.x <= x1).map((v, i) => (
          <g key={v.label}>
            <line y1={M.t} y2={H - M.b} x1={X(v.x)} x2={X(v.x)} stroke={v.color} strokeDasharray="4 3" />
            <text x={X(v.x) + 4} y={M.t + 11 + i * 13} className="ann" fill={v.color}>{v.label}</text>
          </g>
        ))}
        {p.series.map((s) => (
          s.dots ? (
            <g key={s.name}>{s.pts.filter(([x, y]) => isFinite(x) && isFinite(y) && x >= x0 && x <= x1).map(([x, y], i) => <circle key={i} cx={X(x)} cy={Y(y)} r={4} fill={s.color} stroke="#fff" strokeWidth={1.5} />)}</g>
          ) : (
            <path key={s.name} d={path(s.pts)} fill="none" stroke={s.color} strokeWidth={s.width ?? 2} strokeDasharray={s.dash ? '5 4' : undefined} strokeLinejoin="round" />
          )
        ))}
        <text x={M.l + iw / 2} y={H - 4} textAnchor="middle" className="axis">{p.xLabel}</text>
        <text transform={`translate(12 ${M.t + ih / 2}) rotate(-90)`} textAnchor="middle" className="axis">{p.yLabel}</text>
      </svg>
      {p.series.length > 1 && (
        <div className="legend">
          {p.series.map((s) => (
            <span key={s.name}>
              <i style={{ background: s.color, opacity: s.dash ? 0.6 : 1 }} />
              {s.name}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
