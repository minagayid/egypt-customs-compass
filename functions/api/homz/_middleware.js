import { isDemo, fail } from './_lib.mjs';

// No production request can opt into the pilot. Run it at a dedicated origin,
// backed by a separately provisioned fixture KV namespace, or do not run it.
const pilotRoutes = new Map([
  ['/api/homz/health',new Set(['GET'])],
  ['/api/homz/clinic/setup',new Set(['GET'])],
  ['/api/homz/clinic/login',new Set(['POST'])],
  ['/api/homz/clinic/logout',new Set(['POST'])],
  ['/api/homz/clinic/cases',new Set(['GET'])],
  ['/api/homz/clinic/case',new Set(['GET'])],
  ['/api/homz/clinic/image',new Set(['GET'])],
  ['/api/homz/clinic/source-review',new Set(['GET','POST'])],
  // The route that records the decision. Without it the pilot could read a case and never
  // write one, which is the half of the review that matters to the person waiting.
  ['/api/homz/clinic/review',new Set(['POST'])],
  // The approval mechanism: a clinician approving the prescription draft is what releases a
  // medicine to the person. It is named here so the route exists at all on a pilot; it stays shut
  // behind its own declaration (clinicalRelease().prescription), which is off in source.
  ['/api/homz/clinic/prescription',new Set(['POST'])],
  // The decisions a clinician answers about the tool's own behaviour, on the surface they are
  // reviewed from rather than in a chat thread.
  ['/api/homz/clinic/decisions',new Set(['GET','POST'])],
  // The reviewing doctor's own page. It is on this list and it is not open to the pilot at large:
  // the route refuses every account except the one named in HOMZ_REVIEWER_ACCOUNT, and refuses
  // everyone when that is unset. The clinical and prescription switches stay off, so this route
  // accepts or rejects an output and releases nothing.
  ['/api/homz/review',new Set(['GET','POST'])],
]);
export async function onRequest(context) {
  const {env,request}=context;
  if (isDemo(env)) return context.next();
  const url=new URL(request.url);
  let origin;
  try {origin=new URL(env.HOMZ_PILOT_ORIGIN);} catch {}
  if (env.HOMZ_PILOT_MODE !== 'synthetic-only' || !env.HOMZ_PILOT_KV || env.HOMZ_PILOT_KV === env.HOMZ_KV || !origin || origin.protocol!=='https:' ||
      origin.pathname!=='/' || origin.search || origin.hash || origin.username || origin.password ||
      origin.hostname==='atlasworkbench.pages.dev' || origin.hostname.endsWith('.atlasworkbench.pages.dev') ||
      url.origin!==origin.origin)
    return fail(403,'separate_pilot_required','Only an isolated fictional clinic pilot is supported.');
  if (!pilotRoutes.get(url.pathname)?.has(request.method))
    return fail(403,'clinical_release_disabled','Patient intake, model assessment and clinical decisions are unavailable.');
  if (request.method==='POST' && request.headers.get('origin')!==origin.origin)
    return fail(403,'bad_origin','The request must originate on the pilot site.');
  return context.next();
}
