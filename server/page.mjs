import { expired } from './retention.mjs';
import { collectionSettings } from './collection.mjs';
import { lastGood } from './api.mjs';

const AGE_MS = 150_000;

function formatKST(iso) {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}

function escapeHtml(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

export function injectTemperatureIntoHtml(html, { record, lastGoodRecord, intervalSeconds, now = Date.now() }) {
  const validRecord = record && !expired(record, now) ? record : null;
  const ageMs = validRecord ? now - Date.parse(validRecord.captured_at) : null;
  const fresh = Boolean(validRecord && ageMs >= -30_000 && ageMs <= AGE_MS);
  const okFresh = fresh && validRecord?.status === 'ok' && Number.isFinite(validRecord.value_c);

  const displayRecord = okFresh ? validRecord : (lastGoodRecord && !expired(lastGoodRecord, now) ? lastGoodRecord : null);
  const tempText = displayRecord ? Number(displayRecord.value_c).toFixed(1) : '38';
  const qualityText = okFresh
    ? '실측값'
    : displayRecord
      ? `마지막 정상값 · ${Math.max(0, Math.floor((now - Date.parse(displayRecord.captured_at)) / 60000))}분 전`
      : '기본 표시값 · 실측 아님';
  const capturedText = displayRecord ? formatKST(displayRecord.captured_at) : '—';
  const intervalNote = intervalSeconds ? ` · 기록 간격 ${intervalSeconds}초` : '';
  const statusText = okFresh
    ? `TC-06 현재 실측 온도 ${tempText}℃ (판독 ${capturedText} KST${intervalNote})`
    : displayRecord
      ? `TC-06 마지막 정상 온도 ${tempText}℃ (판독 ${capturedText} KST${intervalNote})`
      : '정상 실측 이력이 없어 기본 표시값 38도를 사용합니다.';

  return html
    .replace('<span id="temperature">—</span>', `<span id="temperature">${escapeHtml(tempText)}</span>`)
    .replace('<span id="quality" class="badge">불러오는 중</span>', `<span id="quality" class="badge">${escapeHtml(qualityText)}</span>`)
    .replace('<p id="reading-age" class="reading-age">마지막 실측 확인 중</p>', `<p id="reading-age" class="reading-age">마지막 실측 ${escapeHtml(capturedText)} KST</p>`)
    .replace('<p id="status" role="status">온도를 불러오는 중입니다.</p>', `<p id="status" role="status">${escapeHtml(statusText)}</p>`)
    .replace('<strong id="captured">—</strong>', `<strong id="captured">${escapeHtml(capturedText)}</strong>`);
}

export function createPageHandler(getStore, readIndexHtml) {
  const collection = collectionSettings(getStore);
  return async function handlePage(request) {
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    const baseHtml = readIndexHtml();
    let html = baseHtml;
    try {
      const store = getStore();
      let stored;
      try {
        stored = await store.get('latest', { type: 'json', consistency: 'strong' });
      } catch {
        await new Promise(done => setTimeout(done, 250));
        stored = await store.get('latest', { type: 'json', consistency: 'strong' });
      }
      const now = Date.now();
      const record = stored && !expired(stored, now) ? stored : null;
      let lastGoodRecord = null;
      try { lastGoodRecord = await lastGood(store, record, now); } catch { /* fallback */ }
      let intervalSeconds = null;
      try { intervalSeconds = (await collection.read())?.interval_seconds ?? null; } catch { /* fallback */ }
      html = injectTemperatureIntoHtml(baseHtml, { record, lastGoodRecord, intervalSeconds, now });
    } catch {
      // Fall back safely to static HTML if Blobs is temporarily unreachable.
    }
    const headers = {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Netlify-CDN-Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    };
    return new Response(request.method === 'HEAD' ? null : html, { status: 200, headers });
  };
}
