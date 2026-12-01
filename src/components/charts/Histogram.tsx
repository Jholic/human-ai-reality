import { linear, niceTicks, formatTick } from '../../lib/charts/scales';

export interface HistogramProps {
  id: string;
  title: string;
  desc: string;
  values: ArrayLike<number>;
  domain: [number, number];
  bins: number;
  series: 's1' | 's2';
  truth?: number;
  width?: number;
  height?: number;
  xLabel: string;
}

export function binCounts(values: ArrayLike<number>, domain: [number, number], bins: number): number[] {
  const counts = new Array<number>(bins).fill(0);
  const w = (domain[1] - domain[0]) / bins;
  for (let i = 0; i < values.length; i++) {
    const v = values[i] as number;
    if (!Number.isFinite(v)) continue;
    const k = Math.min(bins - 1, Math.max(0, Math.floor((v - domain[0]) / w)));
    counts[k]! += 1;
  }
  return counts;
}

export default function Histogram(p: HistogramProps) {
  const W = p.width ?? 520;
  const H = p.height ?? 200;
  const m = { t: 18, r: 12, b: 36, l: 40 };
  const counts = binCounts(p.values, p.domain, p.bins);
  const max = Math.max(1, ...counts);
  const x = linear(p.domain, [m.l, W - m.r]);
  const y = linear([0, max], [H - m.b, m.t]);
  const bw = (W - m.l - m.r) / p.bins;
  const ticks = niceTicks(p.domain[0], p.domain[1], 6);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${p.id}-t ${p.id}-d`} className="chart hist">
      <title id={`${p.id}-t`}>{p.title}</title>
      <desc id={`${p.id}-d`}>{p.desc}</desc>
      <line x1={m.l} x2={W - m.r} y1={H - m.b} y2={H - m.b} className="baseline" />
      {counts.map((c, i) =>
        c > 0 ? (
          <rect key={i} x={m.l + i * bw + 1} y={y(c)} width={Math.max(1, bw - 2)} height={H - m.b - y(c)} rx={1.5} className={`bar bar-${p.series}`}>
            <title>{`${formatTick(p.domain[0] + i * ((p.domain[1] - p.domain[0]) / p.bins))}–: ${c}`}</title>
          </rect>
        ) : null,
      )}
      {p.truth !== undefined && <line x1={x(p.truth)} x2={x(p.truth)} y1={m.t} y2={H - m.b} className="truth" />}
      <g className="ticks" aria-hidden="true">
        {ticks.map((t) => (
          <text key={t} x={x(t)} y={H - m.b + 16} textAnchor="middle">
            {formatTick(t)}
          </text>
        ))}
      </g>
      <text className="axis-title" x={W - m.r} y={H - 4} textAnchor="end">
        {p.xLabel}
      </text>
    </svg>
  );
}
