import { search } from "../_lib/innovator-lib.mjs";
/* The topic search hands the platform the scan it could not wait for: a cold patent scan
   takes thirty to sixty seconds and no reader should sit through it, so the answer comes
   back at five seconds saying it is still running, and the scan finishes behind the
   response and is kept for the next reader. */
export const onRequestGet = (context) => search(
  context.request, "patent", undefined, undefined, context.env,
  context.waitUntil ? (p) => context.waitUntil(p) : undefined,
);
