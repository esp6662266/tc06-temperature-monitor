import { getStore } from '@netlify/blobs';
import { createTemperatureMcp } from '../../server/mcp-temperature.mjs';

export default createTemperatureMcp(() => getStore({name:'tc06-monitor-v1',consistency:'strong'}),{log:message=>console.info(message)});
// A small rate budget per caller / domain; no new DB storage or polling.
export const config = {path:'/mcp',rateLimit:{windowSize:60,windowLimit:30,aggregateBy:['ip','domain']}};
