import { describeImage } from '../../../lib/customs/vision.mjs';

const MAX_BYTES = 1024 * 1024;
const MAX_SIDE = 1280;
const reply = (body, status=200) => Response.json(body, {status, headers: {
  'cache-control':'no-store', 'x-content-type-options':'nosniff',
  'cross-origin-resource-policy':'same-origin'
}});
const failed=(error,status)=>reply({ok:false,error},status);

// Browser re-encodes its chosen product photo as a small JPEG.
function dimensions(bytes) {
  if (bytes[0]!==255||bytes[1]!==216) return null;
  for (let i=2; i+8<bytes.length;) {
    if(bytes[i++]!==255) return null;
    while(bytes[i]===255) i++;
    const tag=bytes[i++];
    if(tag===0xda||tag===0xd9) return null;
    const size=(bytes[i]<<8)|bytes[i+1];
    if(size<2||i+size>bytes.length) return null;
    if([0xc0,0xc1,0xc2].includes(tag) && size>=8) return {
      height: (bytes[i+3]<<8)|bytes[i+4], width:(bytes[i+5]<<8)|bytes[i+6]
    };
    i+=size;
  }
  return null;
}

export async function onRequest({request,env}) {
  if(request.method!=='POST') return failed('method',405);
  if(request.headers.get('origin')!==new URL(request.url).origin) return failed('invalid_origin',403);
  if(request.headers.get('content-type')?.trim().toLowerCase()!=='image/jpeg') return failed('invalid_image',415);
  if(Number(request.headers.get('content-length'))>MAX_BYTES) return failed('too_large',413);
  if(!request.body) return failed('invalid_image',400);
  const buf=new Uint8Array(MAX_BYTES);
  let len=0;
  const reader=request.body.getReader();
  try {
    for(;;) {
      const {done,value}=await reader.read();
      if(done)break;
      if(len+value.byteLength>MAX_BYTES) {await reader.cancel();return failed('too_large',413);}
      buf.set(value,len);len+=value.byteLength;
    }
  } catch {return failed('invalid_image',400);}
  const bytes=buf.subarray(0,len);
  const d=dimensions(bytes);
  if(!d?.width||!d?.height||d.width>MAX_SIDE||d.height>MAX_SIDE||len<40||
     bytes[len-2]!==255||bytes[len-1]!==217) return failed('invalid_image',422);
  let binary='';
  for(let i=0;i<len;i+=16384) binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
  const result=await describeImage('data:image/jpeg;base64,'+btoa(binary),env,{publicPhoto:true});
  if(!result.ok) {
    if(result.cause==='invalid_image'||result.cause==='not_a_product') return failed(result.cause,422);
    if(result.cause==='quota_exhausted') return failed('quota_exhausted',429);
    /* Say which failure it is. A deployment with no AI binding will never answer
       until someone binds it, and a retired model will not come back. Both used
       to arrive as "temporarily unavailable", which reads as a passing outage
       and hid the cause from every probe and from the person reading the page. */
    if(result.cause==='not_configured'||result.cause==='terms_required'||result.cause==='model_retired') return failed(result.cause,503);
    return failed('unavailable',503);
  }
  const text=String(result.description).replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim();
  if(!text || text.length>600) return failed('unavailable',503);
  return reply({ok:true,description:text});
}
