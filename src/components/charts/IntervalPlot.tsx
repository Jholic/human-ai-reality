import { linear, niceTicks, formatTick } from '../../lib/charts/scales';
import { MarkerShape } from './LineChart';

export interface IntervalRow {
  id: string;
  label: string;
  estimate: number | null;
  lo: number | null;
  hi: number | null;
  series: 's1' | 's2' | 's3';
  shape: 'circle' | 'square' | 'diamond' | 'triangle';
  dashed?: boolean;
}

export interface IntervalPlotProps {
  id: string;
  title: string;
  desc: string;
  rows: IntervalRow[];
  refs: { value: number; label: string }[];
  domain?: [number, number];
  width?: number;
  xLabel: string;
}

/** Horizontal interval ("forest") plot on a shared slope axis. */
export default function IntervalPlot(p: IntervalPlotProps) {
  const W = p.width ?? 640;
  const rowH = 40;
  const top = 30;
  const H = top + p.rows.length * rowH + 44;
  const L = 170;
  const R = 20;
  const vals = [...p.rows.flatMap((r) => [r.lo, r.hi, r.estimate]), ...p.refs.map((r) => r.value)].filter((v): v is number => v !== null && Number.isFinite(v));
  let dom = p.domain;
  if (!dom) {
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const pad = (hi - lo) * 0.08 || 0.1;
    dom = [lo - pad, hi + pad];
  }
  const x = linear(dom, [L, W - R]);
  const ticks = niceTicks(dom[0], dom[1], 6);
  const clamp = (v: number) => Math.min(Math.max(v, dom![0]), dom![1]);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${p.id}-t ${p.id}-d`} className="chart interval">
      <title id={`${p.id}-t`}>{p.title}</title>
      <desc id={`${p.id}-d`}>{p.desc}</desc>
      <rect x={L} y={top - 10} width={W - L - R} height={p.rows.length * rowH + 10} className="plot-bg" />
      <g className="grid" aria-hidden="true">
        {ticks.map((t) => (
          <line key={t} x1={x(t)} x2={x(t)} y1={top - 10} y2={top + p.rows.length * rowH} />
        ))}
      </g>
      <g className="ticks" aria-hidden="true">
        {ticks.map((t) => (
          <text key={t} x={x(t)} y={top + p.rows.length * rowH + 18} textAnchor="middle">
            {formatTick(t)}
          </text>
        ))}
      </g>
      <text className="axis-title" x={W - R} y={H - 4} textAnchor="end">
        {p.xLabel}
      </text>
      {p.refs.map((r, i) => (
        <g key={r.label} className="ref">
          <line x1={x(r.value)} x2={x(r.value)} y1={top - 10} y2={top + p.rows.length * rowH} />
          <text x={x(r.value)} y={top - 14 - (i % 2) * 0} textAnchor={i % 2 ? 'start' : 'end'} dx={i % 2 ? 4 : -4}>
            {r.label}
          </text>
        </g>
      ))}
      {p.rows.map((r, i) => {
        const cy = top + i * rowH + rowH / 2 - 5;
        const ok = r.estimate !== null && r.lo !== null && r.hi !== null;
        return (
          <g key={r.id}>
            <text x={L - 10} y={cy + 4} textAnchor="end" className="row-label">
              {r.label}
            </text>
            {ok ? (
              <>
                <line
                  x1={x(clamp(r.lo as number))}
                  x2={x(clamp(r.hi as number))}
                  y1={cy}
                  y2={cy}
                  className={`ci ci-${r.series}`}
                  strokeDasharray={r.dashed ? '5 4' : undefined}
                />
                <line x1={x(clamp(r.lo as number))} x2={x(clamp(r.lo as number))} y1={cy - 6} y2={cy + 6} className={`ci ci-${r.series}`} />
                <line x1={x(clamp(r.hi as number))} x2={x(clamp(r.hi as number))} y1={cy - 6} y2={cy + 6} className={`ci ci-${r.series}`} />
                <MarkerShape x={x(clamp(r.estimate as number))} y={cy} shape={r.shape} className={`dot dot-${r.series}`} />
              </>
            ) : (
              <text x={L + 8} y={cy + 4} className="row-na">
                계산 불가 · not computable
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
