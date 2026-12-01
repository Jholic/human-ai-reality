/**
 * JSON helpers that never emit NaN/Infinity (JSON.stringify would silently write null,
 * and some writers emit invalid tokens). Non-finite numbers become null explicitly, and
 * typed arrays become plain arrays.
 */
export function finiteOrNull(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function sanitize(value: unknown): unknown {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (ArrayBuffer.isView(value) && !(value instanceof DataView)) {
    return Array.from(value as unknown as ArrayLike<number>, (v) => (Number.isFinite(v) ? v : null));
  }
  if (Array.isArray(value)) return value.map(sanitize);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue;
      out[k] = sanitize(v);
    }
    return out;
  }
  return value;
}

export function stableJson(value: unknown, pretty = true): string {
  return JSON.stringify(sanitize(value), null, pretty ? 2 : undefined) + '\n';
}

/** Throws if the serialized text contains NaN/Infinity tokens outside strings. */
export function assertStrictJson(text: string): void {
  JSON.parse(text);
  const withoutStrings = text.replace(/"(?:[^"\\]|\\.)*"/g, '""');
  if (/\b(NaN|Infinity)\b/.test(withoutStrings)) throw new Error('non-finite number token in JSON');
}
