import { useMemo, useState } from 'react';
import Frame, { type Margin } from './Frame';
import { linear, niceTicks } from '../../lib/charts/scales';
import { Z_975 } from '../../lib/simulation/stats';

export interface FitLine {
  intercept: number;
  slope: number;
  /** observed x range: solid inside, dashed (extrapolation) outside */
  xMin: number;
  xMax: number;
}

export interface OracleBand {
  intercept: number;
  slope: number;
  xMean: number;
  sxx: number;
  n: number;
  sigma: number;
}

export interface ScatterProps {
  id: string;
  title: string;
  desc: string;
  x: ArrayLike<number>;
  y: ArrayLike<number>;
  xDomain: [number, number];
  yDomain: [number, number];
  shape: 'circle' | 'triangle';
  series: 's1' | 's2';
  fit?: FitLine | null;
  truth?: { a: number; beta: number } | null;
  band?: OracleBand | null;
  animate?: boolean;
  sequential?: boolean;
  width?: number;
  height?: number;
  hover?: boolean;
}

const M: Margin = { t: 26, r: 14, b: 40, l: 44 };
const TRI = 'M0 -5 L4.4 2.6 L-4.4 2.6 Z';

export default function Scatter(p: ScatterProps) {
  const W = p.width ?? 520;
  const H = p.height ?? 380;
  const x = useMemo(() => linear(p.xDomain, [M.l, W - M.r]), [p.xDomain, W]);
  const y = useMemo(() => linear(p.yDomain, [H - M.b, M.t]), [p.yDomain, H]);
  const xTicks = niceTicks(p.xDomain[0], p.xDomain[1], 6);
  const yTicks = niceTicks(p.yDomain[0], p.yDomain[1], 5);
  const [hover, setHover] = useState<number | null>(null);
  const n = p.x.length;
  const pts = useMemo(() => Array.from({ length: n }, (_, i) => [x(p.x[i] as number), y(p.y[i] as number)] as const), [p.x, p.y, x, y, n]);

  const bandPath = useMemo(() => {
    if (!p.band) return null;
    const b = p.band;
    const xs = Array.from({ length: 64 }, (_, i) => p.xDomain[0] + ((p.xDomain[1] - p.xDomain[0]) * i) / 63);
    const half = (xv: number) => Z_975 * b.sigma * Math.sqrt(1 / b.n + (xv - b.xMean) ** 2 / b.sxx);
    const top = xs.map((xv) => `${x(xv).toFixed(1)},${y(b.intercept + b.slope * xv + half(xv)).toFixed(1)}`);
    const bot = xs.reverse().map((xv) => `${x(xv).toFixed(1)},${y(b.intercept + b.slope * xv - half(xv)).toFixed(1)}`);
    return `M${top.join('L')}L${bot.join('L')}Z`;
  }, [p.band, p.xDomain, x, y]);

  type Pt = readonly [number, number];
  const fitSegs: { left: [Pt, Pt]; mid: [Pt, Pt]; right: [Pt, Pt] } | null = p.fit
    ? (() => {
        const f = p.fit;
        const at = (xv: number): Pt => [x(xv), y(f.intercept + f.slope * xv)];
        const [a0, a1] = p.xDomain;
        return { left: [at(a0), at(f.xMin)], mid: [at(f.xMin), at(f.xMax)], right: [at(f.xMax), at(a1)] };
      })()
    : null;
  const seg = (s: [Pt, Pt], cls?: string) => <line x1={s[0][0]} y1={s[0][1]} x2={s[1][0]} y2={s[1][1]} className={cls} />;

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const svg = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
    const px = ((e.clientX - svg.left) / svg.width) * W;
    const py = ((e.clientY - svg.top) / svg.height) * H;
    let best = -1;
    let bd = 22 * 22;
    for (let i = 0; i < pts.length; i++) {
      const d = ((pts[i] as readonly number[])[0]! - px) ** 2 + ((pts[i] as readonly number[])[1]! - py) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    setHover(best >= 0 ? best : null);
  };

  const animClass = p.animate && n <= 400 ? 'pts animate' : 'pts';
  const tip =
    hover !== null && pts[hover]
      ? (() => {
          const [hx, hy] = pts[hover]!;
          const lx = hx > W - 150 ? hx - 140 : hx + 10;
          const ly = hy < 60 ? hy + 10 : hy - 46;
          return (
            <g className="tip" pointerEvents="none">
              <circle cx={hx} cy={hy} r={7} className="tip-ring" />
              <rect x={lx} y={ly} width={132} height={38} rx={6} />
              <text x={lx + 8} y={ly + 15}>
                #{hover} x = {(p.x[hover] as number).toFixed(3)}
              </text>
              <text x={lx + 8} y={ly + 30}>
                y = {(p.y[hover] as number).toFixed(3)}
              </text>
            </g>
          );
        })()
      : null;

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
      xLabel="입력 x (무차원)"
      yLabel="관측 y (무차원)"
      className={p.sequential ? 'seq' : undefined}
      overlay={
        <>
          {p.hover !== false && (
            <rect
              x={M.l}
              y={M.t}
              width={W - M.l - M.r}
              height={H - M.t - M.b}
              fill="transparent"
              onPointerMove={onMove}
              onPointerLeave={() => setHover(null)}
              aria-hidden="true"
            />
          )}
          {tip}
        </>
      }
    >
      {bandPath && <path d={bandPath} className={`band band-${p.series}`} />}
      {p.truth && (
        <line
          x1={x(p.xDomain[0])}
          y1={y(p.truth.a + p.truth.beta * p.xDomain[0])}
          x2={x(p.xDomain[1])}
          y2={y(p.truth.a + p.truth.beta * p.xDomain[1])}
          className="truth"
        />
      )}
      <g className={`${animClass} series-${p.series}`}>
        {pts.map(([px, py], i) =>
          p.shape === 'circle' ? (
            <circle key={i} r={3.8} style={{ transform: `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`, ['--i' as string]: i }} />
          ) : (
            <path key={i} d={TRI} style={{ transform: `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`, ['--i' as string]: i }} />
          ),
        )}
      </g>
      {fitSegs && (
        <g className={`fit fit-${p.series}`}>
          {seg(fitSegs.left, 'extrap')}
          {seg(fitSegs.mid)}
          {seg(fitSegs.right, 'extrap')}
        </g>
      )}
    </Frame>
  );
}
