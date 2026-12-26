import { patentIndexAge, search } from "../_lib/innovator-lib.mjs";
/* The topic search hands the platform the scan it could not wait for: a cold patent scan
   takes thirty to sixty seconds and no reader should sit through it, so the answer comes
   back at five seconds saying it is still running, and the scan finishes behind the
   response and is kept for the next reader. */
/* The index's age, without the register: a scheduled warm job on an hourly cadence asks this
   first and exits when every topic it would warm is fresh, so a skipped run costs nothing.
   No scan starts here, which is the whole point. It lives inside onRequestGet rather than a
   separate onRequest export, because Pages routes a GET to onRequestGet and never reaches a
   general onRequest beside it. */
export const onRequestGet = async (context) => {
  const url = new URL(context.request.url);
  if (url.searchParams.get('index') === 'age') {
    const q = (url.searchParams.get('q') || '').trim();
    if (!q) return Response.json({ error: 'query_required' }, { status: 400 });
    const age = await patentIndexAge(q, context.env);
    return Response.json(age, { headers: { 'cache-control': 'no-store' } });
  }
  return search(
    context.request, "patent", undefined, undefined, context.env,
    context.waitUntil ? (p) => context.waitUntil(p) : undefined,
  );
};
