/**
 * Scene 03 — Interactive Lab: control vs. learnability.
 * Every chart, number, table and download below comes from one call to runLearningExperiment().
 */
import { useMemo, useState } from 'react';
import ParamControls from './ParamControls';
import Scatter from '../charts/Scatter';
import IntervalPlot from '../charts/IntervalPlot';
import Histogram from '../charts/Histogram';
import { useLab, useDebounced, useMotion } from '../../lib/lab/store';
import { DEFAULT_LEARNING_PARAMS, runLearningExperiment, runSlopeMonteCarlo, DEFAULT_SLOPE_MC_REPS, type LearningParams } from '../../lib/simulation/linear';
import { learningCsv, learningResultsJson } from '../../lib/simulation/artifacts';
import { largeSampleRatio, requiredSamples } from '../../lib/simulation/sampling';
import { paddedExtent } from '../../lib/charts/scales';
import { fmt, fmtInterval, sig, fmtInt, fmtPercent } from '../../lib/format';
import { download } from './download';

export default function LearningLab() {
  const lab = useLab();
  const motion = useMotion();
  const params: LearningParams = useMemo(
    () => ({ ...DEFAULT_LEARNING_PARAMS, n: lab.n, sNew: lab.sNew, sigma: lab.sigma, seed: lab.seed }),
    [lab.n, lab.sNew, lab.sigma, lab.seed],
  );
  const r = useMemo(() => runLearningExperiment(params), [params]);
  const [showBand, setShowBand] = useState(true);
  const [showTruth, setShowTruth] = useState(true);
  const [mcOpen, setMcOpen] = useState(false);
  const mcParams = useDebounced(params, 250);
  const mc = useMemo(() => (mcOpen ? runSlopeMonteCarlo(mcParams, DEFAULT_SLOPE_MC_REPS) : null), [mcOpen, mcParams]);

  const xDom = useMemo(() => paddedExtent([...r.data.old.x, ...r.data.new.x], 0.06), [r]);
  const yDom = useMemo(() => paddedExtent([...r.data.old.y, ...r.data.new.y], 0.08), [r]);
  const ratio = largeSampleRatio(params.sOld, params.sNew);
  const nReq = requiredSamples(params.n, params.sOld, params.sNew);
  const announce = useDebounced(
    `n ${params.n}, s_new ${params.sNew}, σ ${params.sigma}, seed ${params.seed}. 상대 정보량 ${sig(r.comparison.informationRatio, 3)}, oracle 표준오차 비율 ${sig(r.comparison.seRatio, 3)}.`,
    600,
  );

  const machine = (key: 'old' | 'new') => {
    const m = r[key];
    const d = r.data[key];
    const f = m.fit;
    return {
      fit:
        f.slope !== null && f.intercept !== null && f.xMin !== null && f.xMax !== null
          ? { intercept: f.intercept, slope: f.slope, xMin: f.xMin, xMax: f.xMax }
          : null,
      band:
        showBand && f.slope !== null && f.intercept !== null && f.sxx && f.xMean !== null && params.sigma > 0
          ? { intercept: f.intercept, slope: f.slope, xMean: f.xMean, sxx: f.sxx, n: params.n, sigma: params.sigma }
          : null,
      d,
    };
  };
  const o = machine('old');
  const w = machine('new');
  const sum = (key: 'old' | 'new') => {
    const m = r[key];
    return `β̂ = ${fmt(m.fit.slope, 3)}, oracle SE = ${fmt(m.oracle.se, 4)}, Sxx = ${fmt(m.fit.sxx, 2)}`;
  };

  const rows = [
    ['기울기 추정 β̂', fmt(r.old.fit.slope), fmt(r.new.fit.slope), '—'],
    ['참 기울기 β (시뮬레이션에서만 앎)', fmt(params.beta, 1), fmt(params.beta, 1), '—'],
    ['Sxx = Σ(xᵢ − x̄)²', fmt(r.old.fit.sxx, 3), fmt(r.new.fit.sxx, 3), sig(r.new.fit.sxx !== null && r.old.fit.sxx ? r.new.fit.sxx / r.old.fit.sxx : null, 4)],
    ['기대값 E[Sxx] = (n − 1)s²', fmt(r.old.expectedSxx, 3), fmt(r.new.expectedSxx, 3), sig(r.new.expectedSxx / r.old.expectedSxx, 4)],
    ['조건부 Fisher 정보 I = Sxx/σ²', fmt(r.old.oracle.information, 2), fmt(r.new.oracle.information, 2), sig(r.comparison.informationRatio, 4)],
    ['oracle 표준오차 σ/√Sxx', fmt(r.old.oracle.se), fmt(r.new.oracle.se), sig(r.comparison.seRatio, 4)],
    ['oracle 95% 구간 (σ 알려짐, z)', fmtInterval(r.old.oracle.ci), fmtInterval(r.new.oracle.ci), '—'],
    [
      `잔차 기반 SE (t, df = ${r.old.fit.df ?? '—'})`,
      fmt(r.old.fit.seResidual),
      fmt(r.new.fit.seResidual),
      sig(r.new.fit.seResidual && r.old.fit.seResidual ? r.new.fit.seResidual / r.old.fit.seResidual : null, 4),
    ],
    ['잔차 기반 95% 구간 (σ 추정, t)', fmtInterval(r.old.fit.ciResidual), fmtInterval(r.new.fit.ciResidual), '—'],
  ];

  const mcDomain = useMemo<[number, number]>(() => {
    if (!mc) return [0, 3];
    const sd = Math.max(mc.new.sdSlope, mc.old.sdSlope);
    return [params.beta - 4 * sd, params.beta + 4 * sd];
  }, [mc, params.beta]);

  return (
    <div className="lab" data-lab="learning">
      <ParamControls keys={['n', 'sNew', 'sigma', 'seed']} title="실험 설정 · Lab parameters (Scene 03–05 공유)" />

      <div className="hero-stats" aria-live="off">
        <div className="stat">
          <span className="stat-label">상대 정보량 I_new / I_old</span>
          <span className="stat-value" data-testid="info-ratio">
            {sig(r.comparison.informationRatio, 4)}
          </span>
          <span className="stat-sub">기대값 (s_new/s_old)² = {sig(r.comparison.spreadRatioSquared, 4)}</span>
        </div>
        <div className="stat">
          <span className="stat-label">oracle 표준오차 비율</span>
          <span className="stat-value" data-testid="se-ratio">
            {sig(r.comparison.seRatio, 4)}×
          </span>
          <span className="stat-sub">불확실성이 몇 배 커졌는가</span>
        </div>
        <div className="stat">
          <span className="stat-label">같은 정밀도에 필요한 표본</span>
          <span className="stat-value" data-testid="n-req">
            ≈ {fmtInt(nReq)}
          </span>
          <span className="stat-sub">
            n = {params.n}의 약 {sig(ratio, 3)}배 · 근사 1 + (n − 1)(s_old/s_new)²
          </span>
        </div>
      </div>
      {params.sNew > params.sOld && (
        <p className="callout callout-ai small">
          반례: 개선 장비의 입력 산포가 더 크면(s_new &gt; 1) 정보량은 오히려 커집니다. 장비 성능 향상이 곧 정보 감소를 뜻하지는 않습니다.
        </p>
      )}
      {params.sNew < 0.05 && (
        <p className="callout callout-warn small">
          x가 거의 일정해지고 있습니다. 같은 n과 σ에서 기울기 표준오차는 구세대의 {sig(r.comparison.seRatio, 3)}배입니다. s가 0이면 기울기는 식별할 수
          없습니다(Sxx = 0).
        </p>
      )}

      <div className="layer-toggles" role="group" aria-label="도표 레이어 · Chart layers">
        <label className="chip">
          <input type="checkbox" checked={showBand} onChange={(e) => setShowBand(e.target.checked)} /> oracle 95% 평균 반응 신뢰대
        </label>
        <label className="chip">
          <input type="checkbox" checked={showTruth} onChange={(e) => setShowTruth(e.target.checked)} /> 참 관계선 (시뮬레이션에서만 알 수 있음)
        </label>
      </div>

      <div className="twin">
        <figure className="chart-card">
          <figcaption className="chart-cap">
            <span className="key key-s1 key-circle" aria-hidden="true" /> 구세대 가상 장비 · s_old = {params.sOld}
            <span className="small muted">{sum('old')}</span>
          </figcaption>
          <Scatter
            id="lab-old"
            title={`구세대 가상 장비 산점도 (n = ${params.n})`}
            desc={`입력 산포 s = ${params.sOld}. ${sum('old')}. 공통 축 범위.`}
            x={o.d.x}
            y={o.d.y}
            xDomain={xDom}
            yDomain={yDom}
            shape="circle"
            series="s1"
            fit={o.fit}
            band={o.band}
            truth={showTruth ? { a: params.a, beta: params.beta } : null}
            animate={motion}
          />
        </figure>
        <figure className="chart-card">
          <figcaption className="chart-cap">
            <span className="key key-s2 key-triangle" aria-hidden="true" /> 개선된 가상 장비 · s_new = {params.sNew}
            <span className="small muted">{sum('new')}</span>
          </figcaption>
          <Scatter
            id="lab-new"
            title={`개선된 가상 장비 산점도 (n = ${params.n})`}
            desc={`입력 산포 s = ${params.sNew}. ${sum('new')}. 공통 축 범위.`}
            x={w.d.x}
            y={w.d.y}
            xDomain={xDom}
            yDomain={yDom}
            shape="triangle"
            series="s2"
            fit={w.fit}
            band={w.band}
            truth={showTruth ? { a: params.a, beta: params.beta } : null}
            animate={motion}
          />
        </figure>
      </div>
      <p className="legend-line small muted">
        실선: 관측 범위 안의 OLS 회귀선 · 점선: 관측 범위 밖 외삽 · 회색 점선: 참 관계 · 음영: σ를 안다고 가정한 평균 반응의 oracle 95% 신뢰대 · 같은 z와 같은
        잡음 e를 두 장비가 공유(공통 난수) · 회귀선은 원인을 증명하지 않습니다.
      </p>

      <figure className="chart-card wide">
        <figcaption className="chart-cap">기울기 추정과 95% 구간 — 같은 축에서 비교</figcaption>
        <IntervalPlot
          id="lab-ci"
          title="기울기 추정값과 95% 구간"
          desc={`구세대 oracle ${fmtInterval(r.old.oracle.ci)}, 개선 oracle ${fmtInterval(r.new.oracle.ci)}, 참값 ${params.beta}.`}
          xLabel="기울기 β (무차원)"
          width={920}
          refs={[{ value: params.beta, label: `참 β = ${params.beta}` }]}
          rows={[
            {
              id: 'o1',
              label: '구세대 · oracle',
              estimate: r.old.fit.slope,
              lo: r.old.oracle.ci?.[0] ?? null,
              hi: r.old.oracle.ci?.[1] ?? null,
              series: 's1',
              shape: 'circle',
            },
            {
              id: 'o2',
              label: '구세대 · 잔차 t',
              estimate: r.old.fit.slope,
              lo: r.old.fit.ciResidual?.[0] ?? null,
              hi: r.old.fit.ciResidual?.[1] ?? null,
              series: 's1',
              shape: 'circle',
              dashed: true,
            },
            {
              id: 'n1',
              label: '개선 · oracle',
              estimate: r.new.fit.slope,
              lo: r.new.oracle.ci?.[0] ?? null,
              hi: r.new.oracle.ci?.[1] ?? null,
              series: 's2',
              shape: 'triangle',
            },
            {
              id: 'n2',
              label: '개선 · 잔차 t',
              estimate: r.new.fit.slope,
              lo: r.new.fit.ciResidual?.[0] ?? null,
              hi: r.new.fit.ciResidual?.[1] ?? null,
              series: 's2',
              shape: 'triangle',
              dashed: true,
            },
          ]}
        />
      </figure>

      <div className="table-scroll">
        <table className="data" data-testid="lab-table">
          <caption>현재 설정의 계산 결과 (모든 값은 위 도표와 같은 계산에서 나옴)</caption>
          <thead>
            <tr>
              <th scope="col">양 · quantity</th>
              <th scope="col" className="r">
                구세대 (s = {params.sOld})
              </th>
              <th scope="col" className="r">
                개선 (s = {params.sNew})
              </th>
              <th scope="col" className="r">
                비율 개선/구세대
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([a, b, c, d]) => (
              <tr key={a}>
                <th scope="row">{a}</th>
                <td className="r num">{b}</td>
                <td className="r num">{c}</td>
                <td className="r num">{d}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted">
        oracle 구간은 참 잡음 분산 σ²를 안다고 가정하므로 현실 데이터에서 자동으로 성립하지 않습니다. 잔차 기반 구간은 σ를 잔차로 추정하고 자유도 n − 2의 t
        분포를 씁니다.
      </p>

      <div className="mc">
        <button type="button" className="btn" aria-expanded={mcOpen} aria-controls="mc-panel" onClick={() => setMcOpen((v) => !v)}>
          {mcOpen ? 'Monte Carlo 닫기' : `Monte Carlo ${DEFAULT_SLOPE_MC_REPS}회 실행 — 추정값 분포와 coverage`}
        </button>
        {mcOpen && mc && (
          <div id="mc-panel" className="mc-panel">
            <p className="small muted">
              반복 {mc.reps}회 · seed 규칙: replication r은 deriveSeed({params.seed}, 100000 + r)로 z와 e를 새로 뽑고 두 장비가 공유합니다. 설정을 바꾸면 0.25초
              뒤 다시 계산합니다.
            </p>
            <div className="twin">
              <figure className="chart-card">
                <figcaption className="chart-cap">
                  <span className="key key-s1" aria-hidden="true" /> 구세대 β̂ 분포
                </figcaption>
                <Histogram
                  id="mc-old"
                  title="구세대 기울기 추정값 분포"
                  desc={`평균 ${fmt(mc.old.meanSlope)}, 표준편차 ${fmt(mc.old.sdSlope)}`}
                  values={mc.old.slopes}
                  domain={mcDomain}
                  bins={40}
                  series="s1"
                  truth={params.beta}
                  xLabel="β̂"
                />
              </figure>
              <figure className="chart-card">
                <figcaption className="chart-cap">
                  <span className="key key-s2" aria-hidden="true" /> 개선 장비 β̂ 분포 (같은 x축)
                </figcaption>
                <Histogram
                  id="mc-new"
                  title="개선 장비 기울기 추정값 분포"
                  desc={`평균 ${fmt(mc.new.meanSlope)}, 표준편차 ${fmt(mc.new.sdSlope)}`}
                  values={mc.new.slopes}
                  domain={mcDomain}
                  bins={40}
                  series="s2"
                  truth={params.beta}
                  xLabel="β̂"
                />
              </figure>
            </div>
            <div className="table-scroll">
              <table className="data">
                <caption>Monte Carlo 요약 ({mc.reps}회)</caption>
                <thead>
                  <tr>
                    <th scope="col">양</th>
                    <th scope="col" className="r">
                      구세대
                    </th>
                    <th scope="col" className="r">
                      개선
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">β̂ 평균 (참값 {params.beta})</th>
                    <td className="r num">{fmt(mc.old.meanSlope)}</td>
                    <td className="r num">{fmt(mc.new.meanSlope)}</td>
                  </tr>
                  <tr>
                    <th scope="row">β̂ 표본 표준편차</th>
                    <td className="r num">{fmt(mc.old.sdSlope)}</td>
                    <td className="r num">{fmt(mc.new.sdSlope)}</td>
                  </tr>
                  <tr>
                    <th scope="row">oracle SE 평균</th>
                    <td className="r num">{fmt(mc.old.meanOracleSe)}</td>
                    <td className="r num">{fmt(mc.new.meanOracleSe)}</td>
                  </tr>
                  <tr>
                    <th scope="row">oracle 95% 구간 coverage</th>
                    <td className="r num">{fmtPercent(mc.old.oracleCoverage)}</td>
                    <td className="r num">{fmtPercent(mc.new.oracleCoverage)}</td>
                  </tr>
                  <tr>
                    <th scope="row">잔차 t 95% 구간 coverage</th>
                    <td className="r num">{fmtPercent(mc.old.residualCoverage)}</td>
                    <td className="r num">{fmtPercent(mc.new.residualCoverage)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="small muted">
              coverage는 {mc.reps}회 중 구간이 참 β를 포함한 비율입니다. 반복 수가 유한하므로 95%에서 몇 %p 벗어날 수 있습니다(이항 표준오차 약{' '}
              {fmtPercent(Math.sqrt((0.95 * 0.05) / mc.reps))}). 공통 난수를 쓰므로 두 장비의 coverage는 같습니다.
            </p>
          </div>
        )}
      </div>

      <div className="downloads">
        <button
          type="button"
          className="btn btn-sm"
          data-testid="dl-csv"
          onClick={() => download(`har-01-data-seed${params.seed}-n${params.n}-s${params.sNew}.csv`, learningCsv(r), 'text/csv')}
        >
          Download current CSV
        </button>
        <button
          type="button"
          className="btn btn-sm"
          data-testid="dl-json"
          onClick={() =>
            download(`har-01-results-seed${params.seed}-n${params.n}-s${params.sNew}.json`, learningResultsJson(r, mc ?? undefined), 'application/json')
          }
        >
          Download current JSON
        </button>
        <span className="small muted">
          현재 조작한 합성 데이터, 모든 파라미터, seed, 생성기 버전이 포함됩니다. 파일은 브라우저에서 만들어지며 어디에도 전송되지 않습니다.
        </span>
      </div>
      <p className="sr-only" aria-live="polite" data-testid="lab-live">
        {announce}
      </p>
    </div>
  );
}
