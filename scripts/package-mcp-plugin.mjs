// Only package after a real deployment endpoint's tool schema and call are verified.
// No network calls or account changes; output outside repository; package contains no secrets.
import { cp, mkdtemp, mkdir, writeFile, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
const endpoint=new URL(process.argv[2] || '');
const host=endpoint.hostname;
if(endpoint.protocol!=='https:'||endpoint.pathname!=='/mcp'||endpoint.port||endpoint.username||endpoint.password||endpoint.search||endpoint.hash||!(host==='tc06-temperature-monitor.netlify.app'||/^[a-z0-9-]+--tc06-temperature-monitor\.netlify\.app$/.test(host)))throw new Error('Verified TC-06 Netlify production or deploy-preview HTTPS /mcp endpoint required');
const output=resolve(process.argv[3]||join(tmpdir(),'tc06-route-selector.zip'));
const work=await mkdtemp(join(tmpdir(),'tc06-package-'));
const dest=join(work,'tc06-route-selector');
await cp(new URL('../plugins/tc06-route-selector/',import.meta.url),dest,{recursive:true});
const manifest=JSON.parse(await readFile(join(dest,'plugin.json'),'utf8'));
if(Array.from(manifest.extensions['com.openai'].interface.shortDescription).length>30)throw Error('Short description too long');
await writeFile(join(dest,'mcp.json'),JSON.stringify({$schema:'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json',mcpServers:{'tc06-netlify':{type:'streamable-http',url:endpoint.href,extensions:{'com.openai':{auth:{type:'none'}}}}}},null,2)+'\n');
// Include a simple square vector icon only in the exported package.
await mkdir(join(dest,'assets'),{recursive:true});
await writeFile(join(dest,'assets','icon.svg'),'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96"><rect width="96" height="96" rx="19" fill="#103f52"/><path d="M39 53V25a9 9 0 0 1 18 0v28a18 18 0 1 1-18 0z" fill="none" stroke="#fff" stroke-width="5"/><path d="M48 35v32" stroke="#fbbf24" stroke-width="8" stroke-linecap="round"/><circle cx="48" cy="69" r="10" fill="#fbbf24"/></svg>\n');
manifest.extensions['com.openai'].interface.logo='./assets/icon.svg';
manifest.extensions['com.openai'].interface.composerIcon='./assets/icon.svg';
await writeFile(join(dest,'plugin.json'),JSON.stringify(manifest,null,2)+'\n');
execFileSync('zip',['-q','-r',output,'tc06-route-selector'],{cwd:work});
console.log(output);
