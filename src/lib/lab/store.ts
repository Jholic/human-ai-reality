/**
 * Shared state for the HAR-01 labs (Scenes 03–05). Every island on the page reads the same
 * parameters, so all charts and numbers update from the same computation. Nothing is persisted
 * or sent anywhere: values live only in this page's memory.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { DEFAULT_LEARNING_PARAMS, PARAM_LIMITS } from '../simulation/linear';
import { isValidSeed } from '../simulation/prng';

export interface LabState {
  n: number;
  sNew: number;
  sigma: number;
  seed: number;
  delta: number;
}

export const LAB_DEFAULTS: Readonly<LabState> = Object.freeze({
  n: DEFAULT_LEARNING_PARAMS.n,
  sNew: DEFAULT_LEARNING_PARAMS.sNew,
  sigma: DEFAULT_LEARNING_PARAMS.sigma,
  seed: DEFAULT_LEARNING_PARAMS.seed,
  delta: 0,
});

let state: LabState = { ...LAB_DEFAULTS };
const listeners = new Set<() => void>();

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function sanitizeLab(patch: Partial<LabState>): Partial<LabState> {
  const out: Partial<LabState> = {};
  if (patch.n !== undefined && Number.isFinite(patch.n)) out.n = Math.round(clamp(patch.n, PARAM_LIMITS.n.min, PARAM_LIMITS.n.max));
  if (patch.sNew !== undefined && Number.isFinite(patch.sNew)) out.sNew = clamp(patch.sNew, PARAM_LIMITS.sNew.min, PARAM_LIMITS.sNew.max);
  if (patch.sigma !== undefined && Number.isFinite(patch.sigma)) out.sigma = clamp(patch.sigma, PARAM_LIMITS.sigma.min, PARAM_LIMITS.sigma.max);
  if (patch.seed !== undefined && isValidSeed(patch.seed)) out.seed = patch.seed;
  if (patch.delta !== undefined && Number.isFinite(patch.delta)) out.delta = clamp(patch.delta, PARAM_LIMITS.delta.min, PARAM_LIMITS.delta.max);
  return out;
}

export const labStore = {
  get: () => state,
  set(patch: Partial<LabState>) {
    const clean = sanitizeLab(patch);
    const next = { ...state, ...clean };
    if ((Object.keys(next) as (keyof LabState)[]).every((k) => next[k] === state[k])) return;
    state = next;
    listeners.forEach((l) => l());
  },
  reset() {
    state = { ...LAB_DEFAULTS };
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

const serverSnapshot = () => LAB_DEFAULTS as LabState;

export function useLab(): LabState {
  return useSyncExternalStore(labStore.subscribe, labStore.get, serverSnapshot);
}

/** Debounced copy of a value (for aria-live announcements and heavy recomputation). */
export function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** True when the user allows motion (Motion On and not Reading Mode, not prefers-reduced-motion with no override). */
export function useMotion(): boolean {
  const subscribe = (cb: () => void) => {
    window.addEventListener('har:settings', cb);
    return () => window.removeEventListener('har:settings', cb);
  };
  const get = () => document.documentElement.dataset['motion'] !== 'off' && document.documentElement.dataset['reading'] !== 'on';
  return useSyncExternalStore(subscribe, get, () => false);
}
