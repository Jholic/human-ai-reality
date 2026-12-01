/**
 * Scene 05 — Can knowledge survive a machine upgrade?
 * A/B/C on the same assumed relation beta_new = beta_old + delta. Failures stay on screen.
 */
import { useMemo } from 'react';
import ParamControls from './ParamControls';
import LineChart from '../charts/LineChart';
import IntervalPlot from '../charts/IntervalPlot';
import { useLab, useDebounced } from '../../lib/lab/store';
import {
  DEFAULT_TRANSFER_PARAMS,
  DEFAULT_TRANSFER_MC_REPS,
  METHOD_LABELS,
  deltaGrid,
  poolingBreakEven,
  runTransferMonteCarlo,
  runTransferOnce,
  sweepDelta,
  type MethodId,
  type TransferParams,
} from '../../lib/simulation/transfer';
import { Z_975 } from '../../lib/simulation/stats';
import { fmt, sig } from '../../lib/format';
import { stableJson } from '../../lib/json';
import { transferSweepCsv } from '../../lib/simulation/artifacts';
import { download } from './download';

const SERIES: Record<MethodId, { series: 's1' | 's2' | 's3'; shape: 'square' | 'circle' | 'diamond'; data: string }> = {
  A: { series: 's1', shape: 'square', data: '구세대 데이터만' },
  B: { series: 's2', shape: 'circle', data: '신규 데이터만' },
  C: { series: 's3', shape: 'diamond', data: '두 데이터 결합' },
};

export default function TransferLab() {
  const lab = useLab();
  const base: TransferParams = useMemo(
    () => ({ ...DEFAULT_TRANSFER_PARAMS, nOld: lab.n, nNew: lab.n, sNew: lab.sNew, sigma: lab.sigma, seed: lab.seed }),
    [lab.n, lab.sNew, lab.sigma, lab.seed],
  );
  const p: TransferParams = useMemo(() => ({ ...base, delta: lab.delta }), [base, lab.delta]);
  const once = useMemo(() => runTransferOnce(p), [p]);
  const mcBase = useDebounced(base, 150);
  const mc = useMemo(() => runTransferMonteCarlo({ ...mcBase, delta: 0 }, DEFAULT_TRANSFER_MC_REPS), [mcBase]);
  const grid = useMemo(() => deltaGrid(), []);
  const sweep = useMemo(() => sweepDelta(mc, grid), [mc, grid]);
  const at = useMemo(() => sweepDelta(mc, [p.delta])[0]!, [mc, p.delta]);
  const be = useMemo(() => poolingBreakEven(sweep), [sweep]);
  const failing = at.C > at.B;
  const ranks = (['A', 'B', 'C'] as MethodId[]).sort((a, b) => at[a] - at[b]);
  const all = sweep.flatMap((s) => [s.A, s.B, s.C]).filter((v) => v > 0 && Number.isFinite(v));
  const yDom: [number, number] = [Math.max(1e-5, Math.min(...all) / 1.6), Math.max(...all) * 1.6];
  const regions: { from: number; to: number; label: string }[] = [];
  if (be.negative !== null) regions.push({ from: -1, to: be.negative, label: 'pooling worse' });
  if (be.positive !== null) regions.push({ from: be.positive, to: 1, label: 'pooling worse' });

  const ci = (est: number | null, v: number | null): [number | null, number | null] =>
    est !== null && v !== null ? [est - Z_975 * Math.sqrt(v), est + Z_975 * Math.sqrt(v)] : [null, null];
  const [aLo, aHi] = ci(once.methods.A.estimate, once.old.variance);
  const [bLo, bHi] = ci(once.methods.B.estimate, once.new.variance);
  const [cLo, cHi] = ci(once.methods.C.estimate, once.pooledVariance);
  const bias = once.weights ? once.weights.old * p.delta : null;
  const cCovers = cLo !== null && cHi !== null ? cLo <= once.betaNew && once.betaNew <= cHi : null;

  const resultsJson = () =>
    stableJson({
      experiment_id: 'HAR-01-X002',
      data_origin: 'synthetic',
      params: { ...p, beta_new: p.betaOld + p.delta },
      single_run: {
        estimates: { A: once.methods.A.estimate, B: once.methods.B.estimate, C: once.methods.C.estimate },
        squared_error: { A: once.methods.A.squaredError, B: once.methods.B.squaredError, C: once.methods.C.squaredError },
        weights: once.weights,
      },
      monte_carlo: { reps: mc.reps, seed_rule: mc.seedRule, mse_at_delta: { A: at.A, B: at.B, C: at.C }, pooling_break_even_delta: be },
    });

  return (
    <div className="lab" data-lab="transfer">
      <ParamControls keys={['delta', 'n', 'sNew', 'sigma']} title="전이 실험 설정 · δ와 공유 설정" />

      <div className={`verdict ${failing ? 'is-fail' : 'is-ok'}`} role="status" data-testid="transfer-verdict">
        {failing ? (
          <>
            <b>전이 실패 구간:</b> δ = {p.delta.toFixed(2)}에서 결합(C)의 평균 제곱오차 {sig(at.C, 3)}가 신규 재학습(B)의 {sig(at.B, 3)}보다 큽니다. C는 δ = 0을
            가정하므로 이번 단일 실행에서 약 {sig(bias, 3)}만큼 편향됩니다
            {cCovers === false ? ' — 그리고 95% 구간이 참값 β_new를 포함하지 않습니다(확신에 찬 오답).' : '.'}
          </>
        ) : (
          <>
            <b>전이가 도움이 되는 구간:</b> δ = {p.delta.toFixed(2)}에서 결합(C)의 평균 제곱오차 {sig(at.C, 3)}가 신규 재학습(B)의 {sig(at.B, 3)}보다 작습니다.
            경계는 약 δ ≈ {sig(be.negative, 3)} ~ {sig(be.positive, 3)}.
          </>
        )}
      </div>

      <div className="flow" aria-label="A/B/C 데이터 흐름과 비교 카드">
        {(['A', 'B', 'C'] as MethodId[]).map((id) => {
          const m = once.methods[id];
          const rank = ranks.indexOf(id) + 1;
          return (
            <article
              key={id}
              className={`flow-card panel series-${SERIES[id].series}${rank === 1 ? ' is-best' : ''}${id === 'C' && failing ? ' is-fail' : ''}`}
              data-testid={`method-${id}`}
            >
              <header>
                <span className={`key key-${SERIES[id].series} key-${SERIES[id].shape}`} aria-hidden="true" />
                <h4>{METHOD_LABELS[id].ko}</h4>
              </header>
              <p className="flow-data small muted">입력: {SERIES[id].data}</p>
              <dl>
                <div>
                  <dt>평균 제곱오차 (MC {mc.reps}회)</dt>
                  <dd className="num big">{sig(at[id], 3)}</dd>
                </div>
                <div>
                  <dt>순위</dt>
                  <dd className="num">{rank} / 3</dd>
                </div>
                <div>
                  <dt>단일 실행 추정값</dt>
                  <dd className="num">{fmt(m.estimate, 4)}</dd>
                </div>
                <div>
                  <dt>단일 실행 제곱오차</dt>
                  <dd className="num">{sig(m.squaredError, 3)}</dd>
                </div>
              </dl>
            </article>
          );
        })}
      </div>
      <p className="small muted">
        평균 제곱오차는 (b − β_new)²의 Monte Carlo 평균이고, 단일 실행 값은 seed {p.seed} 하나의 결과입니다. 두 값의 순위는 다를 수 있습니다. 가중치: w_old ={' '}
        {sig(once.weights?.old ?? null, 3)}, w_new = {sig(once.weights?.new ?? null, 3)}.
      </p>

      <figure className="chart-card wide">
        <figcaption className="chart-cap">
          <span className="key key-s1 key-square" aria-hidden="true" /> A · <span className="key key-s2 key-circle" aria-hidden="true" /> B ·{' '}
          <span className="key key-s3 key-diamond" aria-hidden="true" /> C — δ에 따른 평균 제곱 기울기 오차 (<b>y는 로그 축</b>, 붉은 음영: C가 B보다 나쁜 구간)
        </figcaption>
        <LineChart
          id="transfer-sweep"
          title="세대 간 기울기 변화 δ에 따른 세 방법의 평균 제곱오차"
          desc={`Monte Carlo ${mc.reps}회, 공통 난수. δ = ${p.delta.toFixed(2)}에서 A ${sig(at.A, 3)}, B ${sig(at.B, 3)}, C ${sig(at.C, 3)}. 결합이 신규 재학습보다 나빠지는 경계 δ ≈ ${sig(be.negative, 3)}, ${sig(be.positive, 3)}.`}
          series={[
            { id: 'A', label: METHOD_LABELS.A.ko, series: 's1', points: sweep.map((s) => [s.delta, s.A]) },
            { id: 'B', label: METHOD_LABELS.B.ko, series: 's2', dash: '7 4', points: sweep.map((s) => [s.delta, s.B]) },
            { id: 'C', label: METHOD_LABELS.C.ko, series: 's3', dash: '2 3', points: sweep.map((s) => [s.delta, s.C]) },
          ]}
          xDomain={[-1, 1]}
          yDomain={yDom}
          yLog
          xLabel="δ (β_new − β_old)"
          yLabel="평균 제곱오차 (log₁₀)"
          marker={{ x: p.delta, label: `δ = ${p.delta.toFixed(2)}` }}
          regions={regions}
          dots={[
            { x: p.delta, y: at.A, series: 's1', shape: 'square', label: 'A' },
            { x: p.delta, y: at.B, series: 's2', shape: 'circle', label: 'B' },
            { x: p.delta, y: at.C, series: 's3', shape: 'diamond', label: 'C' },
          ]}
          formatY={(v) => Number(v.toPrecision(2)).toString()}
          width={920}
          height={400}
        />
      </figure>

      <figure className="chart-card wide">
        <figcaption className="chart-cap">단일 실행의 추정값과 oracle 95% 구간 (C의 구간은 δ = 0 가정 아래 계산되어 편향을 반영하지 않음)</figcaption>
        <IntervalPlot
          id="transfer-ci"
          title="세 방법의 기울기 추정과 95% 구간"
          desc={`참 β_old = ${p.betaOld}, 참 β_new = ${(p.betaOld + p.delta).toFixed(2)}. A ${fmt(once.methods.A.estimate, 3)}, B ${fmt(once.methods.B.estimate, 3)}, C ${fmt(once.methods.C.estimate, 3)}.`}
          xLabel="기울기 (무차원)"
          width={920}
          refs={
            p.delta === 0
              ? [{ value: p.betaOld, label: `β_old = β_new = ${p.betaOld}` }]
              : [
                  { value: p.betaOld, label: `β_old ${p.betaOld}` },
                  { value: p.betaOld + p.delta, label: `β_new ${(p.betaOld + p.delta).toFixed(2)}` },
                ]
          }
          rows={[
            { id: 'A', label: 'A 제로샷', estimate: once.methods.A.estimate, lo: aLo, hi: aHi, series: 's1', shape: 'square' },
            { id: 'B', label: 'B 신규만', estimate: once.methods.B.estimate, lo: bLo, hi: bHi, series: 's2', shape: 'circle' },
            { id: 'C', label: 'C 결합', estimate: once.methods.C.estimate, lo: cLo, hi: cHi, series: 's3', shape: 'diamond' },
          ]}
        />
      </figure>

      <div className="downloads">
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => download(`har-01-transfer-delta${p.delta.toFixed(2)}-seed${p.seed}.json`, resultsJson(), 'application/json')}
        >
          Download current JSON
        </button>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => download(`har-01-transfer-sweep-seed${p.seed}.csv`, transferSweepCsv(sweep, p, mc.reps), 'text/csv')}
        >
          Download δ sweep CSV
        </button>
        <span className="small muted">C는 일반적인 전이학습 보장이나 실제 산업 Action 최적화가 아닙니다. 가중치에는 참 σ(oracle)를 사용합니다.</span>
      </div>
    </div>
  );
}
