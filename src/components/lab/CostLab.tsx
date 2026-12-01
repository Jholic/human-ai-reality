/**
 * Scene 04 — The cost of reacquiring knowledge.
 * Relative sample cost first; money/time only from values the reader types in.
 */
import { useMemo, useState, useId } from 'react';
import ParamControls from './ParamControls';
import LineChart from '../charts/LineChart';
import { useLab } from '../../lib/lab/store';
import { PARAM_LIMITS } from '../../lib/simulation/linear';
import { convertCost, logGrid, relativeInformationPerSample, requiredSamples, largeSampleRatio } from '../../lib/simulation/sampling';
import { fmtInt, sig } from '../../lib/format';

const S_OLD = 1;

function NumberField({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder: string }) {
  const id = useId();
  const invalid = value.trim() !== '' && !(Number(value) >= 0);
  return (
    <div className="ctl">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className="ctl-num wide"
        inputMode="decimal"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={invalid || undefined}
      />
      {invalid && (
        <p className="ctl-err" role="alert">
          0 이상의 숫자
        </p>
      )}
    </div>
  );
}

export default function CostLab() {
  const lab = useLab();
  const [sExp, setSExp] = useState(1);
  const [unit, setUnit] = useState('원');
  const [costNormal, setCostNormal] = useState('');
  const [costExp, setCostExp] = useState('');
  const n = lab.n;
  const s = lab.sNew;
  const nReq = requiredSamples(n, S_OLD, s);
  const nExp = requiredSamples(n, S_OLD, sExp);
  const ratio = largeSampleRatio(S_OLD, s);
  const perSample = relativeInformationPerSample(S_OLD, s);
  const grid = useMemo(() => logGrid(PARAM_LIMITS.sNew.min, PARAM_LIMITS.sNew.max, 80), []);
  const curve = useMemo(() => grid.map((sv) => [sv, requiredSamples(n, S_OLD, sv) as number] as [number, number]), [grid, n]);
  const yMax = (requiredSamples(n, S_OLD, PARAM_LIMITS.sNew.min) as number) * 1.4;
  const parse = (v: string) => (v.trim() === '' || !(Number(v) >= 0) ? null : Number(v));
  const totNormal = convertCost(nReq, parse(costNormal));
  const totExp = convertCost(nExp, parse(costExp));
  const datasets = nReq !== null ? nReq / n : null;

  return (
    <div className="lab" data-lab="cost">
      <ParamControls keys={['n', 'sNew']} title="공유 설정 (Scene 03과 같은 값)" />
      <div className="hero-stats">
        <div className="stat">
          <span className="stat-label">표본 1개당 상대 정보량 (s/s_old)²</span>
          <span className="stat-value">{sig(perSample, 3)}</span>
          <span className="stat-sub">정보 감쇠 · information per sample</span>
        </div>
        <div className="stat">
          <span className="stat-label">상대 표본 비용</span>
          <span className="stat-value" data-testid="cost-ratio">
            ×{sig(ratio, 3)}
          </span>
          <span className="stat-sub">대표본 근사 (s_old/s_new)²</span>
        </div>
        <div className="stat">
          <span className="stat-label">가상 실험 횟수</span>
          <span className="stat-value">{sig(datasets, 3)}회</span>
          <span className="stat-sub">n = {n}짜리 구세대 데이터셋 몇 개 분량인가</span>
        </div>
      </div>

      <div className="decay" aria-label="표본당 정보량 막대 (로그 척도)">
        {[1, 0.5, 0.2, 0.1, 0.05, 0.02].map((sv) => {
          const v = (sv / S_OLD) ** 2;
          const width = ((Math.log10(v) + 4) / 4) * 100;
          return (
            <div className={`decay-row${Math.abs(sv - s) < 1e-9 ? ' is-current' : ''}`} key={sv}>
              <span className="decay-s num">s = {sv}</span>
              <span className="decay-bar">
                <span style={{ width: `${Math.max(2, width)}%` }} />
              </span>
              <span className="decay-v num">{sig(v, 3)}</span>
            </div>
          );
        })}
        <p className="small muted">
          막대 길이는 로그 척도(10⁻⁴ ~ 1)입니다. 현재 s_new = {s}의 표본당 정보량은 {sig(perSample, 3)}입니다.
        </p>
      </div>

      <figure className="chart-card wide">
        <figcaption className="chart-cap">
          <span className="key key-s2" aria-hidden="true" /> 같은 기대 정보량을 얻는 데 필요한 정상 운전 표본 수 — <b>로그-로그 축</b>
        </figcaption>
        <LineChart
          id="cost-curve"
          title="입력 산포 s_new에 따른 필요 표본 수"
          desc={`n(s) = 1 + (n − 1)(1/s)². 현재 s_new = ${s}에서 약 ${fmtInt(nReq)}개 (n = ${n}의 ${sig(ratio, 3)}배).`}
          series={[
            { id: '필요 표본', label: 'required n', series: 's2', points: curve },
            {
              id: `기준 n = ${n}`,
              label: 'reference',
              series: 'muted',
              dash: '4 4',
              points: [
                [PARAM_LIMITS.sNew.min, n],
                [PARAM_LIMITS.sNew.max, n],
              ],
            },
          ]}
          xDomain={[PARAM_LIMITS.sNew.min, PARAM_LIMITS.sNew.max]}
          yDomain={[Math.max(1, n / 3), yMax]}
          xLog
          yLog
          xLabel="s_new (log₁₀ 축)"
          yLabel="필요 표본 수 (log₁₀ 축)"
          marker={{ x: s, label: `현재 s_new = ${s} → ${fmtInt(nReq)}` }}
          dots={nReq ? [{ x: s, y: nReq, series: 's2', shape: 'circle', label: 'current' }] : []}
          formatY={(v) => (v >= 1000 ? `${Number((v / 1000).toPrecision(3))}K` : String(Math.round(v)))}
          width={920}
          height={420}
        />
      </figure>

      <div className="routes">
        <article className="route panel panel-pad">
          <h3>경로 A · 정상 운전 데이터만 기다리기</h3>
          <p className="route-n num">≈ {fmtInt(nReq)} 표본</p>
          <p className="small muted">
            s_new = {s}로 운전되는 데이터를 모아 구세대 n = {n}과 같은 기대 정보량을 얻는 데 필요한 양.
          </p>
          {totNormal !== null && (
            <p className="user-cost">
              사용자 가정 비용: <b className="num">{fmtInt(totNormal)}</b> {unit}
            </p>
          )}
        </article>
        <article className="route panel panel-pad">
          <h3>경로 B · 별도 여기(excitation) 실험</h3>
          <div className="ctl">
            <label htmlFor="sexp">실험 중 의도적으로 준 입력 산포 s_exp = {sExp.toFixed(2)}</label>
            <input
              id="sexp"
              type="range"
              min={0.1}
              max={2}
              step={0.05}
              value={sExp}
              onChange={(e) => setSExp(Number(e.target.value))}
              aria-valuetext={sExp.toFixed(2)}
            />
          </div>
          <p className="route-n num">≈ {fmtInt(nExp)} 표본</p>
          <p className="small muted">실험 표본은 정상 운전을 방해하거나 별도 비용·위험이 들 수 있습니다. 이 모형은 그 비용을 포함하지 않습니다.</p>
          {totExp !== null && (
            <p className="user-cost">
              사용자 가정 비용: <b className="num">{fmtInt(totExp)}</b> {unit}
            </p>
          )}
        </article>
      </div>

      <details className="disclosure">
        <summary>비용으로 환산해 보기 (선택 · 직접 입력한 가정값만 사용)</summary>
        <div className="disclosure-body">
          <div className="controls-grid">
            <NumberField label="정상 운전 표본 1개당 비용" value={costNormal} onChange={setCostNormal} placeholder="예: 직접 입력" />
            <NumberField label="여기 실험 표본 1개당 비용" value={costExp} onChange={setCostExp} placeholder="예: 직접 입력" />
            <div className="ctl">
              <label htmlFor="unit">단위 (원, 시간, USD 등)</label>
              <input id="unit" className="ctl-num wide" value={unit} onChange={(e) => setUnit(e.target.value.slice(0, 12))} />
            </div>
          </div>
          <p className="small muted">
            입력값은 이 브라우저 탭에서만 계산에 쓰이고 저장·전송되지 않습니다. 결과는 사용자가 넣은 가정의 산술 결과일 뿐, 실제 제조 비용이나 절감률이
            아닙니다.
          </p>
        </div>
      </details>
    </div>
  );
}
