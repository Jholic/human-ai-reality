import { useId, useState } from 'react';
import { labStore, useLab, LAB_DEFAULTS, type LabState } from '../../lib/lab/store';
import { PARAM_LIMITS } from '../../lib/simulation/linear';
import { UINT32_MAX } from '../../lib/simulation/prng';

type Key = 'n' | 'sNew' | 'sigma' | 'seed' | 'delta';

const META: Record<Exclude<Key, 'seed'>, { label: string; en: string; hint: string; digits: number; log?: boolean }> = {
  n: { label: '표본 수 n', en: 'samples per machine', hint: '장비당 관측 개수', digits: 0 },
  sNew: { label: '개선 장비의 입력 산포 s_new', en: 'input spread, improved machine', hint: '구세대는 s_old = 1로 고정 (로그 슬라이더)', digits: 2, log: true },
  sigma: { label: '관측 잡음 σ', en: 'noise standard deviation', hint: '두 장비에 같은 잡음', digits: 2 },
  delta: { label: '세대 간 기울기 변화 δ', en: 'slope drift between generations', hint: 'β_new = β_old + δ', digits: 2 },
};

const LOG_STEPS = 1000;
const toLogPos = (v: number, lo: number, hi: number) => Math.round((Math.log(v / lo) / Math.log(hi / lo)) * LOG_STEPS);
const fromLogPos = (p: number, lo: number, hi: number) => Number((lo * (hi / lo) ** (p / LOG_STEPS)).toPrecision(3));

function Slider({ k, value }: { k: Exclude<Key, 'seed'>; value: number }) {
  const id = useId();
  const m = META[k];
  const lim = PARAM_LIMITS[k];
  const [text, setText] = useState(value.toFixed(m.digits));
  const [error, setError] = useState<string | null>(null);
  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    // Sync the text box when the shared value changes elsewhere (slider, another scene, Reset).
    setPrev(value);
    setText(value.toFixed(m.digits));
    setError(null);
  }
  const commit = (raw: string) => {
    const v = Number(raw);
    if (raw.trim() === '' || !Number.isFinite(v)) return setError('숫자를 입력하세요');
    if (v < lim.min || v > lim.max) return setError(`${lim.min}–${lim.max} 범위`);
    setError(null);
    labStore.set({ [k]: v } as Partial<LabState>);
  };
  const pos = m.log ? toLogPos(value, lim.min, lim.max) : value;
  return (
    <div className="ctl">
      <div className="ctl-top">
        <label htmlFor={`${id}-r`}>
          {m.label}{' '}
          <span className="ctl-en" lang="en">
            {m.en}
          </span>
        </label>
        <input
          className="ctl-num"
          inputMode="decimal"
          aria-label={`${m.label} 직접 입력`}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-e` : undefined}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && commit((e.target as HTMLInputElement).value)}
        />
      </div>
      <input
        id={`${id}-r`}
        type="range"
        min={m.log ? 0 : lim.min}
        max={m.log ? LOG_STEPS : lim.max}
        step={m.log ? 1 : lim.step}
        value={pos}
        aria-valuetext={`${value.toFixed(m.digits)}`}
        onChange={(e) => {
          const raw = Number(e.target.value);
          labStore.set({ [k]: m.log ? fromLogPos(raw, lim.min, lim.max) : raw } as Partial<LabState>);
        }}
      />
      <div className="ctl-foot">
        <span>{lim.min}</span>
        <span className="ctl-hint">{m.hint}</span>
        <span>{lim.max}</span>
      </div>
      {error && (
        <p className="ctl-err" id={`${id}-e`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function SeedControl({ value }: { value: number }) {
  const id = useId();
  const [text, setText] = useState(String(value));
  const [error, setError] = useState<string | null>(null);
  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    setPrev(value);
    setText(String(value));
    setError(null);
  }
  const commit = (raw: string) => {
    if (!/^\d+$/.test(raw.trim())) return setError('0 이상의 정수');
    const v = Number(raw.trim());
    if (v > UINT32_MAX) return setError(`최대 ${UINT32_MAX}`);
    setError(null);
    labStore.set({ seed: v });
  };
  const random = () => {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    labStore.set({ seed: a[0] as number });
  };
  return (
    <div className="ctl">
      <div className="ctl-top">
        <label htmlFor={`${id}-s`}>
          난수 seed{' '}
          <span className="ctl-en" lang="en">
            32-bit, 0–{UINT32_MAX}
          </span>
        </label>
      </div>
      <div className="seed-row">
        <input
          id={`${id}-s`}
          className="ctl-num seed"
          inputMode="numeric"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-e` : undefined}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && commit((e.target as HTMLInputElement).value)}
        />
        <button type="button" className="btn btn-sm" onClick={random}>
          새 seed
        </button>
      </div>
      {error && (
        <p className="ctl-err" id={`${id}-e`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export default function ParamControls({ keys, title }: { keys: Key[]; title?: string }) {
  const s = useLab();
  const changed = (Object.keys(LAB_DEFAULTS) as (keyof LabState)[]).some((k) => s[k] !== LAB_DEFAULTS[k]);
  return (
    <fieldset className="controls">
      <legend>{title ?? '실험 설정 · Parameters'}</legend>
      <div className="controls-grid">{keys.map((k) => (k === 'seed' ? <SeedControl key={k} value={s.seed} /> : <Slider key={k} k={k} value={s[k]} />))}</div>
      <div className="controls-foot">
        <button type="button" className="btn btn-sm" onClick={() => labStore.reset()} disabled={!changed}>
          기본값으로 Reset
        </button>
        <span className="small muted">
          기본값: n = {LAB_DEFAULTS.n}, s_old = 1, s_new = {LAB_DEFAULTS.sNew}, σ = {LAB_DEFAULTS.sigma}, seed = {LAB_DEFAULTS.seed}, δ = 0 · 모든 장면이 같은
          설정을 공유합니다 · 조작값은 저장·전송되지 않습니다
        </span>
      </div>
    </fieldset>
  );
}
