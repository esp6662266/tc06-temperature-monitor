import test from 'node:test';
import assert from 'node:assert/strict';
import { createTemperatureMcp, TOOL_NAME, SOURCE_URL } from '../server/mcp-temperature.mjs';
import { createAPI } from '../server/api.mjs';
import { readLatestTemperature } from '../server/temperature-read.mjs';
import { MemoryStore } from '../server/memory-store.mjs';
import { config } from '../netlify/functions/mcp-temperature.mjs';
import { randomUUID } from 'node:crypto';

const now = Date.parse('2026-12-31T03:00:00Z');
const url='https://test.invalid/mcp';
const headers={'Content-Type':'application/json','Accept':'application/json, text/event-stream'};
const request=(method,params={},id=1,extra={})=>new Request(url,{method:'POST',headers:{...headers,...extra},body:JSON.stringify({jsonrpc:'2.0',id,method,params})});
const record=(age=0,extra={})=>({id:randomUUID(),asset:'TC-06',device_id:'fixture',captured_at:new Date(now-age).toISOString(),recorded_at:new Date(now-age).toISOString(),status:'ok',value_c:123.4,confidence:95,source_clock:'12:00:00',...extra});
const route=async(row,lastGood=null)=>{
  const seen=[];const logs=[];const store={async get(key,options){assert.ok(['latest','last-good'].includes(key));assert.equal(options.consistency,'strong');seen.push(key);return key==='latest'?row:lastGood;},};
  return {seen,logs,store,handler:createTemperatureMcp(()=>store,{clock:()=>now,log:v=>logs.push(v)})};
};
const call=(args={})=>request('tools/call',{name:TOOL_NAME,arguments:args});

test('MCP initialize, discover and list expose one read-only non-mutating tool, no measurement read',async()=>{
  const {handler,seen}=await route(null);
  const response=await handler(request('initialize',{protocolVersion:'2025-11-25',clientInfo:{name:'fixture',version:'1'},capabilities:{}}));
  assert.equal(response.status,200);assert.equal((await response.json()).result.protocolVersion,'2025-11-25');
  assert.equal((await (await handler(request('server/discover'))).json()).result.supportedVersions[0],'2025-11-25');
  const tools=(await (await handler(request('tools/list'))).json()).result.tools;
  assert.equal(tools.length,1);assert.equal(tools[0].name,TOOL_NAME);assert.equal(tools[0].annotations.readOnlyHint,true);assert.equal(tools[0].annotations.destructiveHint,false);assert.equal(seen.length,0);
  assert.equal(config.path,'/mcp');assert.deepEqual(config.rateLimit,{windowSize:60,windowLimit:30,aggregateBy:['ip','domain']});
});
test('MCP only gets latest once and returns explicit route, actual measurement and timestamps, no additional fields',async()=>{
  const row=record(1000);const {handler,seen,logs}=await route(row);
  const res=await handler(call());assert.equal(res.status,200);assert.equal(res.headers.get('cache-control'),'no-store');
  const {result}=await res.json();
  assert.deepEqual(result.structuredContent,{asset:'TC-06',temperature_c:123.4,status:'ok',captured_at:row.captured_at,observed_at:new Date(now).toISOString(),last_good_c:row.value_c,last_good_at:row.captured_at,route:'netlify',source_url:SOURCE_URL});
  assert.deepEqual(JSON.parse(result.content[0].text),result.structuredContent);assert.deepEqual(seen,['latest']);assert.equal(logs.length,1);
});
test('stale, failed, invalid, no data and future time never become current temperature',async()=>{
  for(const [row,status]of[[record(150001),'stale'],[record(1,{status:'window_missing',value_c:null}),'window_missing'],[record(1,{value_c:'123.4'}),'source_error'],[record(-30001),'stale'],[record(35*86400000),'no_data'],[null,'no_data']]){
    const {handler}=await route(row);
    const result=(await (await handler(call())).json()).result.structuredContent;
    assert.equal(result.status,status);assert.equal(result.temperature_c,null);assert.equal(result.route,'netlify');
  }
});
test('stale last-good is separate, bounded and never repackaged as current',async()=>{
  const old=record(160000,{value_c:321.5});
  const {handler,seen}=await route(record(1000,{status:'window_missing',value_c:null}),old);
  const data=(await (await handler(call())).json()).result.structuredContent;
  assert.equal(data.temperature_c,null);assert.equal(data.status,'window_missing');assert.equal(data.last_good_c,321.5);assert.equal(data.last_good_at,old.captured_at);assert.deepEqual(seen,['latest','last-good']);
  const stale=record(160000);const {handler:staleHandler}=await route(stale,record(190000));
  const s=(await (await staleHandler(call())).json()).result.structuredContent;assert.equal(s.temperature_c,null);assert.equal(s.last_good_c,stale.value_c);assert.equal(s.last_good_at,stale.captured_at);
  for(const invalid of [record(35*86400000),record(-30001),record(1000,{value_c:null}),record(1000,{status:'window_missing',value_c:null})]){
    const {handler:invalidHandler}=await route(null,invalid);const v=(await (await invalidHandler(call())).json()).result.structuredContent;assert.equal(v.temperature_c,null);assert.equal(v.last_good_c,null);assert.equal(v.last_good_at,null);
  }
});
test('freshness uses original timestamp and exactly 150 seconds; REST shares projection',async()=>{
  const row=record(150000);const {store}=await route(row);
  assert.equal((await readLatestTemperature(store,()=>now)).data.temperature_c,123.4);
  // REST default clock, compare current synthetic fixture without writes to operating data.
  const mem=new MemoryStore();const row2={...record(),captured_at:new Date(Date.now()-5000).toISOString(),recorded_at:new Date(Date.now()-1000).toISOString()};
  await mem.setJSON('latest',row2);const api=createAPI(()=>mem);
  const rest=await (await api(new Request('https://test.invalid/api/temperature'))).json();
  const mcp=(await (await createTemperatureMcp(()=>mem)(call())).json()).result.structuredContent;
  for(const key of ['asset','temperature_c','status','captured_at'])assert.equal(mcp[key],rest[key]);
});
test('invalid requests never invoke store; no arbitrary route, write or URL parameter accepted',async()=>{
  const {handler,seen}=await route(null);
  assert.equal((await handler(new Request(url))).status,405);
  assert.equal((await handler(request('tools/list',{},1,{Origin:'https://evil.invalid'}))).status,403);
  assert.equal((await handler(new Request(url,{method:'POST',body:'x',headers}))).status,400);
  assert.equal((await handler(new Request(url,{method:'POST',body:' '.repeat(16385),headers}))).status,413);
  assert.equal((await handler(new Request(url,{method:'POST',body:'[]',headers}))).status,400);
  for(const params of [{name:'ingest',arguments:{}},{name:TOOL_NAME,arguments:{route:'gpt-site'}},{name:TOOL_NAME,arguments:{url:'https://evil.invalid'}}]){
    const r=await handler(request('tools/call',params));assert.equal((await r.json()).error.code,-32602);
  }
  assert.deepEqual(seen,[]);
});
test('storage unavailable returns error without fallback, retry bounded to two reads',async()=>{
  let calls=0;const handler=createTemperatureMcp(()=>({async get(){calls++;throw Error('unavailable');}}));
  const result=(await (await handler(call())).json()).result;assert.equal(result.isError,true);assert.match(result.content[0].text,/자동 대체하지 않습니다/);assert.equal(calls,2);
});

test('real Streamable HTTP client round-trips initialization, discovery, and tool call over local loopback',async()=>{
  const {createServer}=await import('node:http');
  const {Client}=await import('@modelcontextprotocol/sdk/client/index.js');
  const {StreamableHTTPClientTransport}=await import('@modelcontextprotocol/sdk/client/streamableHttp.js');
  const {handler,seen}=await route(record());
  const http=createServer(async(req,res)=>{
    const response=await handler(new Request(`http://127.0.0.1:${http.address().port}${req.url}`,{method:req.method,headers:req.headers,...(req.method==='POST'?{body:req,duplex:'half'}:{})}));
    res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
  });
  await new Promise(resolve=>http.listen(0,'127.0.0.1',resolve));
  const client=new Client({name:'tc06-local-test',version:'1.0.0'});
  try{
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${http.address().port}/mcp`)));
    const tools=await client.listTools();assert.equal(tools.tools.length,1);assert.equal(tools.tools[0].name,TOOL_NAME);
    const result=await client.callTool({name:TOOL_NAME,arguments:{}});assert.equal(result.structuredContent.temperature_c,123.4);assert.equal(result.structuredContent.route,'netlify');assert.deepEqual(seen,['latest']);
  }finally{await client.close();await new Promise(resolve=>http.close(resolve));}
});
