import type { ReactNode } from 'react';
import { formatTick, type Scale } from '../../lib/charts/scales';

export interface Margin {
  t: number;
  r: number;
  b: number;
  l: number;
}

export interface FrameProps {
  id: string;
  title: string;
  desc: string;
  width: number;
  height: number;
  margin: Margin;
  x: Scale;
  y: Scale;
  xTicks: number[];
  yTicks: number[];
  xLabel: string;
  yLabel: string;
  xFormat?: (v: number) => string;
  yFormat?: (v: number) => string;
  children?: ReactNode;
  overlay?: ReactNode;
  className?: string;
}

/** Shared chart chrome: hairline grid, tick labels, axis titles, clip path. Text uses text tokens only. */
export default function Frame(p: FrameProps) {
  const xf = p.xFormat ?? formatTick;
  const yf = p.yFormat ?? formatTick;
  const [x0, x1] = p.x.range;
  const [y0, y1] = p.y.range;
  const clip = `${p.id}-clip`;
  return (
    <svg
      viewBox={`0 0 ${p.width} ${p.height}`}
      role="img"
      aria-labelledby={`${p.id}-t ${p.id}-d`}
      className={`chart ${p.className ?? ''}`}
      preserveAspectRatio="xMidYMid meet"
    >
      <title id={`${p.id}-t`}>{p.title}</title>
      <desc id={`${p.id}-d`}>{p.desc}</desc>
      <defs>
        <clipPath id={clip}>
          <rect x={x0} y={Math.min(y0, y1)} width={x1 - x0} height={Math.abs(y0 - y1)} />
        </clipPath>
      </defs>
      <rect x={x0} y={Math.min(y0, y1)} width={x1 - x0} height={Math.abs(y0 - y1)} className="plot-bg" />
      <g className="grid" aria-hidden="true">
        {p.yTicks.map((t) => (
          <line key={`gy${t}`} x1={x0} x2={x1} y1={p.y(t)} y2={p.y(t)} />
        ))}
        {p.xTicks.map((t) => (
          <line key={`gx${t}`} y1={Math.min(y0, y1)} y2={Math.max(y0, y1)} x1={p.x(t)} x2={p.x(t)} />
        ))}
      </g>
      <g className="ticks" aria-hidden="true">
        {p.yTicks.map((t) => (
          <text key={`ty${t}`} x={x0 - 8} y={p.y(t) + 4} textAnchor="end">
            {yf(t)}
          </text>
        ))}
        {p.xTicks.map((t) => (
          <text key={`tx${t}`} x={p.x(t)} y={Math.max(y0, y1) + 18} textAnchor="middle">
            {xf(t)}
          </text>
        ))}
      </g>
      <text className="axis-title" x={x1} y={p.height - 4} textAnchor="end">
        {p.xLabel}
      </text>
      <text className="axis-title" x={x0} y={Math.min(y0, y1) - 8} textAnchor="start">
        {p.yLabel}
      </text>
      <g clipPath={`url(#${clip})`}>{p.children}</g>
      {p.overlay}
    </svg>
  );
}
