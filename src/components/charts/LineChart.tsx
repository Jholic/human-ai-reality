import { useMemo, useState } from 'react';
import Frame, { type Margin } from './Frame';
import { linear, log10Scale, logTicks, niceTicks, formatTick } from '../../lib/charts/scales';

export interface Series {
  id: string;
  label: string;
  series: 's1' | 's2' | 's3' | 'muted';
  dash?: string;
  points: [number, number][];
}

export interface LineChartProps {
  id: string;
  title: string;
  desc: string;
  series: Series[];
  xDomain: [number, number];
  yDomain: [number, number];
  xLog?: boolean;
  yLog?: boolean;
  xLabel: string;
  yLabel: string;
  marker?: { x: number; label: string } | null;
  /** shaded x-intervals, e.g. where pooling is worse than re-learning */
  regions?: { from: number; to: number; label: string }[];
  dots?: { x: number; y: number; series: Series['series']; shape: 'circle' | 'square' | 'diamond' | 'triangle'; label: string }[];
  width?: number;
  height?: number;
  formatY?: (v: number) => string;
  formatX?: (v: number) => string;
}

const M: Margin = { t: 28, r: 18, b: 42, l: 58 };

export function MarkerShape({ x, y, shape, className }: { x: number; y: number; shape: 'circle' | 'square' | 'diamond' | 'triangle'; className: string }) {
  if (shape === 'square') return <rect x={x - 4.5} y={y - 4.5} width={9} height={9} rx={1.5} className={className} />;
  if (shape === 'diamond') return <path d={`M${x} ${y - 6} L${x + 6} ${y} L${x} ${y + 6} L${x - 6} ${y} Z`} className={className} />;
  if (shape === 'triangle') return <path d={`M${x} ${y - 6} L${x + 5.2} ${y + 3} L${x - 5.2} ${y + 3} Z`} className={className} />;
  return <circle cx={x} cy={y} r={4.5} className={className} />;
}

export default function LineChart(p: LineChartProps) {
  const W = p.width ?? 640;
  const H = p.height ?? 360;
  const x = useMemo(() => (p.xLog ? log10Scale : linear)(p.xDomain, [M.l, W - M.r]), [p.xDomain, p.xLog, W]);
  const y = useMemo(() => (p.yLog ? log10Scale : linear)(p.yDomain, [H - M.b, M.t]), [p.yDomain, p.yLog, H]);
  const xTicks = p.xLog ? logTicks(...p.xDomain) : niceTicks(p.xDomain[0], p.xDomain[1], 8);
  const yTicks = p.yLog ? logTicks(...p.yDomain) : niceTicks(p.yDomain[0], p.yDomain[1], 5);
  const [hx, setHx] = useState<number | null>(null);
  const path = (pts: [number, number][]) =>
    pts
      .filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && (!p.yLog || b > 0) && (!p.xLog || a > 0))
      .map(([a, b], i) => `${i ? 'L' : 'M'}${x(a).toFixed(1)} ${y(Math.min(Math.max(b, p.yDomain[0]), p.yDomain[1])).toFixed(1)}`)
      .join('');
  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    setHx(Math.min(Math.max(x.invert(px), p.xDomain[0]), p.xDomain[1]));
  };
  const nearest = (s: Series, xv: number) => {
    let best = s.points[0];
    for (const pt of s.points) if (best && Math.abs(pt[0] - xv) < Math.abs(best[0] - xv)) best = pt;
    return best;
  };
  const fy = p.formatY ?? formatTick;
  const fx = p.formatX ?? formatTick;
  const tipX = hx !== null ? x(hx) : 0;
  return (
    <Frame
      id={p.id}
      title={p.title}
      desc={p.desc}
      width={W}
      height={H}
      margin={M}
      x={x}
      y={y}
      xTicks={xTicks}
      yTicks={yTicks}
      xLabel={p.xLabel}
      yLabel={p.yLabel}
      yFormat={p.formatY}
      xFormat={p.formatX}
      overlay={
        <>
          <rect
            x={M.l}
            y={M.t}
            width={W - M.l - M.r}
            height={H - M.t - M.b}
            fill="transparent"
            onPointerMove={onMove}
            onPointerLeave={() => setHx(null)}
            aria-hidden="true"
          />
          {hx !== null && (
            <g className="tip" pointerEvents="none">
              <line x1={tipX} x2={tipX} y1={M.t} y2={H - M.b} className="crosshair" />
              {(() => {
                const lx = tipX > W - 190 ? tipX - 178 : tipX + 10;
                const rows = p.series.map((s) => ({ s, pt: nearest(s, hx) }));
                return (
                  <>
                    <rect x={lx} y={M.t + 4} width={168} height={22 + rows.length * 16} rx={6} />
                    <text x={lx + 8} y={M.t + 20}>
                      {p.xLabel.split(' ')[0]} = {fx(nearest(p.series[0]!, hx)?.[0] ?? hx)}
                    </text>
                    {rows.map(({ s, pt }, i) => (
                      <text key={s.id} x={lx + 8} y={M.t + 36 + i * 16}>
                        {s.id}: {pt ? fy(pt[1]) : '—'}
                      </text>
                    ))}
                  </>
                );
              })()}
            </g>
          )}
        </>
      }
    >
      {(p.regions ?? []).map((r) => (
        <g key={`${r.from}-${r.to}`} className="region">
          <rect x={x(r.from)} y={M.t} width={Math.max(0, x(r.to) - x(r.from))} height={H - M.t - M.b} />
        </g>
      ))}
      {p.marker && (
        <g className="marker">
          <line x1={x(p.marker.x)} x2={x(p.marker.x)} y1={M.t} y2={H - M.b} />
          <text x={x(p.marker.x) + 6} y={M.t + 14}>
            {p.marker.label}
          </text>
        </g>
      )}
      {p.series.map((s) => (
        <path key={s.id} d={path(s.points)} className={`line line-${s.series}`} strokeDasharray={s.dash} />
      ))}
      {(p.dots ?? []).map((d, i) => (
        <MarkerShape key={i} x={x(d.x)} y={y(Math.min(Math.max(d.y, p.yDomain[0]), p.yDomain[1]))} shape={d.shape} className={`dot dot-${d.series}`} />
      ))}
    </Frame>
  );
}
