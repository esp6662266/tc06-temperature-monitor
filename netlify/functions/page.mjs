import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getStore } from '@netlify/blobs';
import { createPageHandler } from '../../server/page.mjs';

let cachedHtml = null;
function readIndexHtml() {
  if (!cachedHtml) {
    cachedHtml = readFileSync(join(process.cwd(), 'web', 'index.html'), 'utf8');
  }
  return cachedHtml;
}

export default createPageHandler(
  () => getStore({ name: 'tc06-monitor-v1', consistency: 'strong' }),
  readIndexHtml,
);
