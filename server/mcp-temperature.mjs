import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { readLatestTemperature, readPublicLastGood } from './temperature-read.mjs';

export const TOOL_NAME = 'get_tc06_temperature_netlify';
export const SOURCE_URL = 'https://tc06-temperature-monitor.netlify.app/api/temperature';
const MAX_REQUEST = 16 * 1024;
const noCache = {'Cache-Control':'no-store', 'Netlify-CDN-Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff'};
const response = (text,status,extra) => new Response(text,{status, headers:{...noCache,...extra}});

async function boundedJSON(request){
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return {error:415};
  const length = Number(request.headers.get('content-length'));
  if (length > MAX_REQUEST) return {error:413};
  const reader = request.body?.getReader();
  if (!reader) return {error:400};
  const chunks=[]; let total=0;
  try {
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      total+=value.byteLength;
      if(total>MAX_REQUEST){await reader.cancel();return {error:413};}
      chunks.push(value);
    }
    return {message:JSON.parse(Buffer.concat(chunks).toString('utf8'))};
  } catch {return {error:400};}
}

// Public, as explicitly approved for the existing read-only temperature API.
// This server exposes strictly less than that API. No backend credentials, no
// write handlers, no proxy to any caller-supplied URL, no fallback and no polling.
export function createTemperatureMcp(getStore, { clock=Date.now, log=()=>{} }={}) {
  return async request => {
    if(request.method!=='POST')return response('POST required',405,{Allow:'POST'});
    const origin=request.headers.get('origin');
    if(origin&&origin!==new URL(request.url).origin)return response('Origin not allowed',403);
    const {message,error}=await boundedJSON(request);
    if(error)return response('Invalid MCP request',error);
    // Do not allow multiple tool calls per function invocation.
    if(!message||Array.isArray(message)||typeof message!=='object')return response('Single MCP request required',400);
    // Compatibility with the existing Site tool's discovery caller; advertise
    // only protocol versions actually implemented by the SDK transport.
    if(message.jsonrpc==='2.0'&&message.method==='server/discover'&&(typeof message.id==='string'||typeof message.id==='number')){
      return Response.json({jsonrpc:'2.0',id:message.id,result:{supportedVersions:['2025-11-25','2025-06-18','2025-03-26'],capabilities:{tools:{}}}},{headers:noCache});
    }
    if(message.method==='tools/call'&&(message.params?.name!==TOOL_NAME || (message.params?.arguments !== undefined && (message.params.arguments===null||typeof message.params.arguments!=='object'||Array.isArray(message.params.arguments)||Object.keys(message.params.arguments).length)))){
      return Response.json({jsonrpc:'2.0',id:message.id??null,error:{code:-32602,message:'Only the Netlify temperature lookup with no arguments is available'}},{headers:noCache});
    }
    const server = new McpServer({name:'tc06-netlify-readonly',version:'1.1.0'});
    server.registerTool(TOOL_NAME,{
      title:'TC-06 현재 온도 · Netlify만',
      description:'Netlify의 최신 실측 온도와 캡처·조회 시각, 기존에 공개된 마지막 정상값과 시각을 읽기 전용으로 조회합니다. temperature_c가 null이면 현재 온도 확인 불가로 설명하고 상태를 알리세요. last_good_c는 과거 실측값으로 구분하며 원래 캡처 시각을 한국 시각으로 표시하세요.',
      inputSchema:{}, annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false},
    },async()=>{
      try {
        const store=getStore();
        const {data,record,now}=await readLatestTemperature(store,clock);
        const lastGood=await readPublicLastGood(store,record,now,data.status);
        const result={...data,...lastGood,route:'netlify',source_url:SOURCE_URL};
        log('tc06-mcp temperature netlify read');
        return {content:[{type:'text',text:JSON.stringify(result)}],structuredContent:result};
      }catch {
        log('tc06-mcp temperature netlify unavailable');
        return {isError:true,content:[{type:'text',text:'Netlify에서 현재 TC-06 온도를 확인하지 못했습니다. 다른 조회 경로로 자동 대체하지 않습니다.'}]};
      }
    });
    const transport=new WebStandardStreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true});
    await server.connect(transport);
    try {
      const result=await transport.handleRequest(new Request(request.url,{method:'POST',headers:request.headers,body:JSON.stringify(message)}));
      // JSON mode does not hold open a serverless stream. Copy response before
      // disposal and return the SDK's status and protocol headers.
      const body=await result.arrayBuffer();
      const headers=new Headers(result.headers);
      for(const [key,value] of Object.entries(noCache)) headers.set(key,value);
      return new Response(body.byteLength?body:null,{status:result.status,headers});
    }finally{await transport.close();await server.close();}
  };
}
