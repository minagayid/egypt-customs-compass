# Same-origin proxy contract

`GET /api/genopedia` accepts exactly one action parameter, with optional `cursor` on `q` only. Responses are JSON with `Cache-Control` and `X-Content-Type-Options: nosniff`. Non-GET returns 405. No user data, session cookie or upstream key is needed. No arbitrary URL passthrough, cross-origin API access, upstream redirects, bulk endpoint, coordinate generation or biological inference.

| Request | Successful response | Cache TTL |
| --- | --- | --- |
| `?q=MB` or `?q=insulin&cursor=…` | `{status:"ok",candidates:[{id,name,genes,organism,taxon}],total,nextCursor}` with up to 12 reviewed human hits in UniProt source order and one explicit horse hit when requested on the first page. `nextCursor` is opaque and null on the last page. `total` may be null if the source omits it. Exact match is selected automatically only if unambiguous among all returned hits; otherwise the page asks which record. `{status:"outOfScope",candidates:[],total:0}` means no scoped hit, not global absence. | 15 min |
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

### Audit restoration check

The current public route failed live QA with `rna.status=unavailable`; the public response at the time did not say whether the gate was missing, unreachable, or the provider had failed. A direct bounded fetch of NM_005368.3 succeeded. This change tags transient panel failures with `rna.stage` (`gateUnbound`, `gate`, or `efetch`) so the preview can distinguish them. The tag intentionally exposes no provider errors or private binding details. The panel stays honest, links the named RefSeq record, and does not invent a map. The binding is required to restore live maps; do not silently bypass it.

After the deploy owner has approved the external work: confirm or deploy `ops/ncbi-gate/` as `genopedia-ncbi-gate` on the existing Cloudflare Free account and confirm `GENOPEDIA_NCBI_GATE` is set for both Preview and Production on the `atlasworkbench` Pages project. Keep any existing bindings. Add or repair it through the project's existing dashboard or declaration, not a second competing project-wide config. Redeploy the preview after binding. Test a fresh GET `/api/genopedia?id=P02144` on that preview and require `rna.status=ok`, `NM_005368.3`, `NP_005359.1`, `ENST00000397326.7`, coordinates 73–537 and 1,070 nt; a 200 alone does not pass. If `gateUnbound`, add/correct the Pages binding; if `gate`, inspect the named Worker, namespace, and logs in the same account; if `efetch`, inspect outbound HTTP status and Retry-After (with no bypass). Repeat a verified known record in the phone-width visual check on the built preview.

Binding state: GENOPEDIA_NCBI_GATE -> genopedia-ncbi-gate / NcbiGate was applied to the atlasworkbench Pages project production environment on 2026-12-17, and the Worker was deployed in the same account.
