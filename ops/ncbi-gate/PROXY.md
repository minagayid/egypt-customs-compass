# Same-origin proxy contract

`GET /api/genopedia` accepts exactly one action parameter, with optional `cursor` and `scope` on `q` only. Responses are JSON with `Cache-Control` and `X-Content-Type-Options: nosniff`. Non-GET returns 405. No user data, session cookie or upstream key is needed. No arbitrary URL passthrough, cross-origin API access, upstream redirects, bulk endpoint, coordinate generation or biological inference.

| Request | Successful response | Cache TTL |
| --- | --- | --- |
| `?q=MB`, `?q=insulin&cursor=…`, or `?q=Q9NP10&scope=all` | `{status:"ok",candidates:[{id,name,genes,organism,taxon,reviewed}],total,nextCursor,unreviewedStatus}` with up to 12 reviewed human hits in UniProt source order and one explicit horse hit when requested on the first page. `nextCursor` is opaque and null on the last page. `total` may be null if the source omits it. Exact match is selected automatically only if unambiguous among all returned hits; otherwise the page asks which record. `{status:"outOfScope",candidates:[],total:0}` means no scoped hit, not global absence. | 15 min |
| `?id=P02144` | `{status:"ok",id,name,genes,organism,taxon,length,mass,sequence,experimental,predicted,rna}`. One checked record per request. `sequence` can be `null` above the display limit (20,000 characters). | 6 hr if no transient panel failure |
| `?coverage=1` | `{status:"ok",human,examples:1}`; `human` comes from the UniProt count header, not a checked-in number. This counts scoped UniProt entries, not entries with complete panels or necessarily unique genes. | 24 hr |

Search scope defaults to `reviewed` (reviewed human UniProt entries and the fixed horse example). `scope=all` also searches human unreviewed UniProt metadata; an unreviewed row is an outbound source link only and must not be opened as a GenoPedia profile. The `/api/genopedia?id=…` profile route independently enforces the original reviewed scope. When the reviewed search has no hits, `unreviewedStatus` separately reports `hasMatches`, `noMatches`, or `unavailable` for the unreviewed count check; it is `null` when that check is not needed. This field is not a live count of all UniProt entries. Pagination retains the same query and scope throughout.

The page maps supported Arabic aliases before calling the proxy. A caller submitting raw Arabic receives `unmappedArabic` 422 and an `englishNameGeneOrAccession` hint without a provider request, not a no-match response.

Non-profile errors: `invalid` 400, `outOfScope` or direct record `missing` 404, `limited` 429 with `Retry-After`, `unavailable`/`unverified` 502. Successful profile payloads include each panel's own `status`: `ok`, `noCrossRef`, `missing`, `unsupported`, `unverified`, `tooLarge`, `limited`, or `unavailable`. A missing mirror is distinct from a missing AlphaFold entry. Partial responses with retryable source failures or missing mirrors are `no-store`; all non-2xx responses are `no-store`.

- `experimental.ok`: `{id,methods,resolution,chains}`. Each chain is an array of `[residueIndex,x,y,z]` for plotted Cα atoms. Matched PDB and UniProt identifiers, cross-referenced chain IDs and experimental method required. The single representative entry is the first explicitly mapped supported method; no claim about best or all structures.
- `predicted.ok`: `{entry,mirror,revision,mean,points}`. Full canonical single-chain F1 only. Coordinates come from BinaryCIF at `models.rcsb.org`, not direct AlphaFold file links. Model ID, revision, coordinate-derived residue string and indexing must match metadata and UniProt. `[residueIndex,x,y,z,pLDDT]`. Mean is over the returned points.
- `rna.ok`: `{id,nonHuman,total,refProtein,length,start,end,ensembl}`. Reads NCBI's annotated contiguous CDS and annotated protein translation; compares IDs and translation to the linked source record and UniProt canonical sequence. No base sequence is returned. `ensembl` is `null` if no MANE pair is listed. `total` counts supported linked versioned transcript IDs, not all isoforms. Complex, partial or disagreeing CDS annotations are unverified and not plotted.

### Cache and operational bounds

Production uses scoped, normalized keys in the Cloudflare Cache API; edge caches are per data center. In-flight requests with the same normalized key share work per isolate. Only ten distinct in-flight calls are admitted per isolate. Replies are size-bounded and source calls time out after 8.5 seconds. UniProt 429 and 503 with `Retry-After` open a per-isolate cooldown; if the source omits the header, wait 60 seconds. Do not automatically retry upstream. A deployment with sustained traffic should add an HTTP ingress rate limit at `/api/genopedia` under its existing free-plan controls and check limits on the actual account first; no request path depends on buying one.

NCBI documents [3 requests per second without a key](https://www.ncbi.nlm.nih.gov/books/NBK25497/). The EFetch path selects only one transcript and first applies a per-isolate minimum spacing, then uses a single shared `NcbiGate` object for the entire deployment, with one admitted start every 400 ms. The global gate rejects bursts and remembers upstream retry time. If it cannot be reached or is unbound, the Pages Function does not send requests to EFetch and the transcript panel reports unavailability. The standalone local test uses the in-process minimum spacing only, since all calls come from one process. Other project applications that use the same outbound arrangement should share the gate or keep their own aggregate below the provider limit. If the operator has registered `tool=GenoPedia` and a service developer contact with NCBI, set optional `GENOPEDIA_NCBI_EMAIL` to that registered developer address. Do not set it to a reader or any unapproved address. No email was sent for this work.

### Deployment: bind the private gate Worker as a service

The latest public failure was `rna.stage=gateUnbound`. The direct namespace binding was removed during deployment. Cloudflare supports an external Durable Object namespace binding in general, but [Pages cannot define and deploy its own Durable Object class or migration](https://developers.cloudflare.com/pages/functions/bindings/). Use the documented Pages **Service binding** path instead. It preserves the gate Worker, SQLite migration `v1`, object name `efetch-v1`, and shared cooldown. The new Worker `fetch` front admits only the two internal gate operations and does not serve data. Keep `workers_dev = false`, `preview_urls = false` and `routes = []`; the Worker does not need a public endpoint or custom domain.

Do these in order, after the deploy owner has permission:

1. Deploy the updated Worker from `ops/ncbi-gate/` to the existing account and name `genopedia-ncbi-gate`, using the current config (e.g. run `wrangler deploy --config ops/ncbi-gate/wrangler.toml` from the repo root). This changes the front only; do not rename the Worker or create a second namespace/migration.
2. In Cloudflare **Workers & Pages → atlasworkbench → Settings → Bindings**, create a **Service binding** named `GENOPEDIA_NCBI_GATE_SERVICE` pointing at `genopedia-ncbi-gate` in Preview and Production. Preserve unrelated bindings. Do not add the old `GENOPEDIA_NCBI_GATE` Durable Object namespace binding if it blocked deployment. If the project is managed via Wrangler rather than the dashboard, merge the equivalent block into its existing Pages configuration in each environment; do not introduce a competing project config:

   ```toml
   [[services]]
   binding = "GENOPEDIA_NCBI_GATE_SERVICE"
   service = "genopedia-ncbi-gate"
   ```

3. With both bindings in place, publish the Pages code to an isolated preview. The API prefers the service binding. It does not retry through a leftover namespace if the service fails, because the prior call may already have been admitted. A previously working direct namespace is still supported when no service binding is configured.
4. On the preview, GET `/api/genopedia?id=P02144`. Require `rna.status=ok`, `NM_005368.3`, `NP_005359.1`, `ENST00000397326.7`, coordinates 73–537 and 1,070 nt; HTTP 200 alone does not pass. Open the built `/genopedia/` at phone width, search `P02144` and inspect the visible RefSeq map. If `gateUnbound`, check the deployment environment and binding name. If `gate`, inspect the Service binding target, Worker deployment and logs or 429/Retry-After. If `efetch`, inspect NCBI's outbound response or cooldown. Do not bypass the gate. Only after preview approval apply the normal production deployment, then repeat the same checks. Pagination is independent and can be checked with the existing insulin query.

The provider rate policy remains unchanged. No paid service, NCBI key, new Cloudflare domain or public gate endpoint is needed. This runbook does not authorize deployment.
