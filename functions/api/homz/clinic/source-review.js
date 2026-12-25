import { clinicalRelease, demoRefusal, fail, getKV, guard, isDemo, json, sha256Hex } from '../_lib.mjs';
import { assignedCase, resolveClinician, mayReview } from './_access.mjs';

// The source review reads a case's original JSON; it answered 401 on its own session check.

const FIELDS=['code','operator','value','unit'];
const COMPARATORS=new Set(['','<','<=','>','>=']);
const isObject=q=>q!==null&&typeof q==='object'&&!Array.isArray(q);
const fields=(code,operator,value,unit)=>({code,operator,value,unit});
function projected(record){
  // Only operator-seeded, fictional FHIR R4 quantities in this slice. Missing,
  // ambiguous and unsupported entries are not silently dropped.
  const b=record.fixture_bundle;
  const e=record.fixture_extracted;
  if(b?.resourceType!=='Bundle'||b.type!=='collection'||!Array.isArray(b.entry)||
      !Array.isArray(e)||!e.length||e.length>20||e.length!==b.entry.length||
      !Number.isSafeInteger(record.revision)||record.revision<1) return null;
  const rows=[];
  for(const [i,item] of b.entry.entries()){
    const o=item?.resource, q=o?.valueQuantity, x=e[i];
    const list=o?.code?.coding;
    const cs=Array.isArray(list)?list.filter(c=>c?.system==='http://loinc.org'):[];
    if(o?.resourceType!=='Observation'||o.status!=='final'||o.modifierExtension||o.component||o.dataAbsentReason||
        Object.keys(o).filter(k=>/^value[A-Z]/.test(k)).length!==1||
        cs.length!==1||!/^\d{1,7}-\d$/.test(cs[0]?.code??'')||q?.system!=='http://unitsofmeasure.org'||
        q.modifierExtension||!COMPARATORS.has(q.comparator??'')||
        typeof q.code!=='string'||!q.code||q.code.length>28||typeof q.value!=='number'||!Number.isFinite(q.value)||
        !isObject(x)||Object.keys(x).length!==4||!/^\d{1,7}-\d$/.test(x.code??'')||
        !COMPARATORS.has(x.operator)||typeof x.value!=='number'||!Number.isFinite(x.value)||
        typeof x.unit!=='string'||!x.unit||x.unit.length>28) return null;
    rows.push({index:i+1,source:fields(cs[0].code,q.comparator??'',q.value,q.code),extracted:fields(x.code,x.operator,x.value,x.unit)});
  }
  return rows;
}
function originMatches(request,env){
  return env.HOMZ_PILOT_MODE==='synthetic-only' && new URL(request.url).origin===env.HOMZ_PILOT_ORIGIN;
}
async function load(env,request){
  const who=await resolveClinician(env,request);
  if(!who.ok||!mayReview(who.person)) return fail(401,'signed_out','Sign in with an assigned clinic account.');
  const doctor=who.person;
  const id=new URL(request.url).searchParams.get('id');
  const record=await assignedCase(env,doctor,id);
  if(!record) return fail(404,'not_found','That case is not in your assigned queue.');
  const rows=projected(record);
  if(!rows) return fail(422,'unsupported_fixture','This review needs a complete synthetic FHIR fixture.');
  const sourceText=JSON.stringify(record.fixture_bundle);
  if(sourceText.length>64*1024) return fail(422,'unsupported_fixture','This fixture is too large.');
  const digest=await sha256Hex(JSON.stringify([doctor.tenant,id,record.revision,sourceText,rows]));
  return {doctor,id,rows,digest,revision:record.revision,sourceText};
}
async function boundedBody(request) {
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||'')||!request.body) return null;
  const reader=request.body.getReader();
  const decoder=new TextDecoder('utf-8',{fatal:true});
  try{
    let b=0,t='';
    for(;;){const r=await reader.read();if(r.done)break;b+=r.value.length;if(b>8192){await reader.cancel();return null;}
      t+=decoder.decode(r.value,{stream:true});}
    return JSON.parse(t+decoder.decode());
  }catch{return null;}
}
const notEnabled=()=>fail(403,'separate_pilot_required','Source comparison is only available in the separate pilot.');
export async function onRequestGet({request,env}){
  if(isDemo(env)) return demoRefusal();
  if(!clinicalRelease(env).clinical)return fail(403,'clinical_release_disabled','Clinical case records are unavailable.');
  return readSourceReview(env,request);
}
/** The read behind the gate, exported so the gate can be shut in a test. */
export async function readSourceReview(env,request){
  if(!originMatches(request,env))return notEnabled();
  try{
    const d=await load(env,request);
    if(d instanceof Response)return d;
    return json({purpose:'synthetic_source_review',revision:d.revision,digest:d.digest,rows:d.rows,original_json:d.sourceText});
  }catch(e){return guard(e);}
}
export async function onRequestPost({request,env}){
  if(isDemo(env)) return demoRefusal();
  if(!clinicalRelease(env).clinical)return fail(403,'clinical_release_disabled','Clinical case records are unavailable.');
  return decideSourceReview(env,request);
}
/** The decision behind the gate, exported for the same reason. */
export async function decideSourceReview(env,request){
  if(!originMatches(request,env))return notEnabled();
  if(request.headers.get('origin')!==new URL(request.url).origin)return fail(403,'bad_origin','The request must originate on the pilot site.');
  try{
    const d=await load(env,request);
    if(d instanceof Response)return d;
    const body=await boundedBody(request);
    if(!isObject(body)||Object.keys(body).length!==2||!Array.isArray(body.confirmed))return fail(400,'invalid_confirmation','Confirm each field against the original.');
    if(body.digest!==d.digest)return fail(409,'source_changed','Open the latest version of the source.');
    if(d.rows.some(r=>FIELDS.some(k=>!Object.is(r.source[k],r.extracted[k]))))
      return fail(409,'source_mismatch','An extracted field disagrees with the source.');
    if(body.confirmed.length!==d.rows.length||body.confirmed.some((r,i)=>!isObject(r)||Object.keys(r).length!==5||
        r.index!==i+1||FIELDS.some(k=>r[k]!==true)))
      return fail(422,'comparison_incomplete','Confirm every field against the original.');
    const receipt={kind:'synthetic_source_review',revision:d.revision,digest:d.digest,clinicianId:d.doctor.clinicianId,tenant:d.doctor.tenant,at:new Date().toISOString()};
    await getKV(env).put(`source-review:${d.doctor.tenant}:${d.id}:${d.doctor.clinicianId}:${d.digest}`,JSON.stringify(receipt),{expirationTtl:86400});
    return json({source_reviewed:true,clinical_release:false,revision:d.revision});
  }catch(e){return guard(e);}
}
