import { getStore } from '@netlify/blobs';
import { createAPI } from '../../server/api.mjs';

const handle = createAPI(() => getStore({ name: 'tc06-monitor-v1', consistency: 'strong' }));
const allowed = new Set(['latest','temperature','ingest','settings','retention','trend','analysis','history','audio']);
export default async (request) => {
  const route = new URL(request.url).pathname.split('/').filter(Boolean).pop();
  const response = await handle(request);
  // Path/method/status only: do not log payload, temperatures, caller IDs, or query values.
  console.info(`tc06-request ${allowed.has(route) ? route : 'other'} ${request.method} ${response.status}`);
  return response;
};
