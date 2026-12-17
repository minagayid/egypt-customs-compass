# Same-origin proxy contract

`GET /api/genopedia` accepts exactly one query parameter. Responses are JSON with `Cache-Control` and `X-Content-Type-Options: nosniff`. Non-GET returns 405. No user data, session cookie or upstream key is needed. No arbitrary URL passthrough, cross-origin API access, upstream redirects, bulk endpoint, coordinate generation or biological inference.

| Request | Successful response | Cache TTL |
| --- | --- | --- |
| `?q=MB` | `{status:"ok",candidates:[{id,name,genes,organism,taxon}],total}` with up to 12 reviewed human hits and one explicit horse hit when requested. Exact match is selected automatically only if unambiguous among all returned hits; otherwise the page asks which record. `{status:"outOfScope",candidates:[],total:0}` means no scoped hit, not global absence. | 15 min |
| `?id=P02144` | `{status:"ok",id,name,genes,organism,taxon,length,mass,sequence,experimental,predicted,rna}`. One checked record per request. `sequence` can be `null` above the display limit (20,000 characters). | 6 hr if no transient panel failure |
| `?coverage=1` | `{status:"ok",human,examples:1}`; `human` comes from the UniProt count header, not a checked-in number. This counts scoped UniProt entries, not entries with complete panels or necessarily unique genes. | 24 hr |

Non-profile errors: `invalid` 400, `outOfScope` or direct record `missing` 404, `limited` 429 with `Retry-After`, `unavailable`/`unverified` 502. Successful profile payloads include each panel's own `status`: `ok`, `noCrossRef`, `missing`, `unsupported`, `unverified`, `tooLarge`, `limited`, or `unavailable`. A missing mirror is distinct from a missing AlphaFold entry. Partial responses with retryable source failures or missing mirrors are `no-store`; all non-2xx responses are `no-store`.

- `experimental.ok`: `{id,methods,resolution,chains}`. Each chain is an array of `[residueIndex,x,y,z]` for plotted Cα atoms. Matched PDB and UniProt identifiers, cross-referenced chain IDs and experimental method required. The single representative entry is the first explicitly mapped supported method; no claim about best or all structures.
- `predicted.ok`: `{entry,mirror,revision,mean,points}`. Full canonical single-chain F1 only. Coordinates come from BinaryCIF at `models.rcsb.org`, not direct AlphaFold file links. Model ID, revision, coordinate-derived residue string and indexing must match metadata and UniProt. `[residueIndex,x,y,z,pLDDT]`. Mean is over the returned points.
- `rna.ok`: `{id,nonHuman,total,refProtein,length,start,end,ensembl}`. Reads NCBI's annotated contiguous CDS and annotated protein translation; compares IDs and translation to the linked source record and UniProt canonical sequence. No base sequence is returned. `ensembl` is `null` if no MANE pair is listed. `total` counts supported linked versioned transcript IDs, not all isoforms. Complex, partial or disagreeing CDS annotations are unverified and not plotted.

### Cache and operational bounds

Production uses scoped, normalized keys in the Cloudflare Cache API; edge caches are per data center. In-flight requests with the same normalized key share work per isolate. Only ten distinct in-flight calls are admitted per isolate. Replies are size-bounded and source calls time out after 8.5 seconds. UniProt 429 and 503 with `Retry-After` open a per-isolate cooldown; if the source omits the header, wait 60 seconds. Do not automatically retry upstream. A deployment with sustained traffic should add an HTTP ingress rate limit at `/api/genopedia` under its existing free-plan controls and check limits on the actual account first; no request path depends on buying one.

NCBI documents [3 requests per second without a key](https://www.ncbi.nlm.nih.gov/books/NBK25497/). The EFetch path selects only one transcript and first applies a per-isolate minimum spacing, then uses a single shared `NcbiGate` object for the entire deployment, with one admitted start every 400 ms. The global gate rejects bursts and remembers upstream retry time. If it cannot be reached or is unbound, the Pages Function does not send requests to EFetch and the transcript panel reports unavailability. The standalone local test uses the in-process minimum spacing only, since all calls come from one process. Other project applications that use the same outbound arrangement should share the gate or keep their own aggregate below the provider limit. If the operator has registered `tool=GenoPedia` and a service developer contact with NCBI, set optional `GENOPEDIA_NCBI_EMAIL` to that registered developer address. Do not set it to a reader or any unapproved address. No email was sent for this work.

### Pages binding

Cloudflare [requires a separate Worker for the Durable Object](https://developers.cloudflare.com/pages/functions/bindings/); new SQLite-backed objects are [available on Workers Free within its limits](https://developers.cloudflare.com/durable-objects/platform/pricing/). Confirm the actual account plan and existing app config before deployment. From `ops/ncbi-gate/`, deploy `worker.mjs` with its `wrangler.toml` (no public route). Add a Pages binding for both preview and production as appropriate:

```toml
[[durable_objects.bindings]]
name = "GENOPEDIA_NCBI_GATE"
class_name = "NcbiGate"
script_name = "genopedia-ncbi-gate"
```

If the project uses dashboard-managed bindings, set that variable name there rather than overwriting its Wrangler source of truth. Re-deploy Pages to activate a new binding. Verify on a preview that RefSeq returns `ok`, fail-closed behavior is visible without a binding, and a burst returns a throttle status rather than issuing extra EFetch requests. No deployment or live Cloudflare binding verification has been performed here.
