import { expired } from './retention.mjs';

// Shared current-temperature projection, used by REST and the read-only MCP.
// No writes, no history scans, no interpolation or default temperature.
export const MAX_TEMPERATURE_AGE_MS = 150_000;
const FAILURES = new Set(['anchor_missing','ambiguous_anchor','occluded','ocr_failed',
  'value_suspect','low_confidence','freshness_unverified','stale_source','source_error','window_missing','ocr_timeout']);

export async function readLatestTemperature(store, clock = Date.now) {
  let stored;
  try { stored = await store.get('latest', { type: 'json', consistency: 'strong' }); }
  catch {
    await new Promise(done => setTimeout(done, 250));
    stored = await store.get('latest', { type: 'json', consistency: 'strong' });
  }
  const now = clock();
  const captured = Date.parse(stored?.captured_at);
  const valid = stored?.asset === 'TC-06' && Number.isFinite(captured) && !expired(stored, now);
  const record = valid ? stored : null;
  const ageMs = record ? now - captured : null;
  const fresh = Boolean(record && ageMs >= -30_000 && ageMs <= MAX_TEMPERATURE_AGE_MS);
  const status = record ? !fresh ? 'stale' : record.status === 'ok' && typeof record.value_c === 'number' && Number.isFinite(record.value_c) && Math.abs(record.value_c) <= 9999.9 ? 'ok' : FAILURES.has(record.status) ? record.status : 'source_error' : 'no_data';
  return { record, now, data: { asset:'TC-06', temperature_c:status === 'ok' ? record.value_c : null,
    status, captured_at:record?.captured_at ?? null, observed_at:new Date(now).toISOString() } };
}
