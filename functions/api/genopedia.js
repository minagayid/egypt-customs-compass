import {createHandler,createNcbiGate} from '../../lib/service.mjs';
// Keep deduplication in the isolate across requests. Cache.put is awaited by the route.
const handle=createHandler({cache:globalThis.caches?.default});
export function onRequest(context){return handle(context.request,{ncbiGate:createNcbiGate(context.env.GENOPEDIA_NCBI_GATE,context.env.GENOPEDIA_NCBI_GATE_SERVICE),ncbiEmail:context.env.GENOPEDIA_NCBI_EMAIL});}
