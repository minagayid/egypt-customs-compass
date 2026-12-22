# What a HomzDoctor case stores

This is the statement the product owes the person who types into it. It describes what the
code does today, not what it might do later. Every line here is checkable in the repository,
and the ones marked *(measured)* are checked by a test on every run.

## What is stored

One case is one record, plus up to two photographs kept separately.

**The record** (`case:<id>` in the store):

- the case id, and a hash of the token that opens it — never the token itself;
- when it was created and last changed;
- the intake: the person's own words (up to 4,000 characters, and a flag if they were cut), the
  appointment date or "none yet", age band, sex, main concern, how long, severity 0–10, how it
  started, what makes it worse or better, symptoms, medicines, allergies, long-term conditions,
  and what they already have;
- the screening result (triage), the read of the story, lab values, the medicines resolved, the
  completeness check, and the model's assessment and prescription draft where they ran;
- review decisions: who, what, and when, with the earlier ones kept in a history.

**The photographs** (`img:<id>:0` and `img:<id>:1`): the image bytes and their MIME type. They
are resized in the browser before upload and are capped at about half a megabyte each.

## Where it lives

Cloudflare Workers KV, in the namespace this deployment binds as `HOMZ_KV` (a pilot deployment
binds a separate `HOMZ_PILOT_KV`). The site itself runs on Cloudflare Pages. Cloudflare, Inc.
is the infrastructure processor; it stores the bytes and serves the site.

## How long it stays

**120 days** from the write, for the record and for each photograph separately. After that the
store expires them.

**Deleting a case deletes it now.** The delete path removes the record and every photograph
under that case id, by prefix, without reading the record first — so a failed read cannot leave
a photograph behind. *(measured: `tests/homz-case-photo-delete.test.mjs` files a case with a
photograph, counts the keys in the store, deletes through the route, and counts again — the
store goes from `[]` to two keys and back to `[]`, and the photograph no longer reads back.)*

There is no "restore a deleted case" path. A deletion is final, and the page says so before it
happens.

## Who can read it

- **Anyone holding the case link.** A case is opened by its id and the token that came with it.
  The link is the key; there is no account required to file a case or to open one. That is why
  the page tells the person to share it only with their clinician.
- **A clinician named in the server-side grant list** (`HOMZ_CLINIC_GRANTS`), for the case ids
  that list names, and only for cases marked as operator-seeded synthetic fixtures.
- **A reviewer** with the `reviewer` role and an entry in the same grant list, for the cases
  granted to them.
- **The operator of the deployment**, through the Cloudflare account that holds the namespace.
- **Cloudflare**, as the processor, under its own terms.

## Who is responsible

The controller is the operator of this deployment. Today that is **Mina Gayid**, and it is his
to confirm in writing before a real case is filed. If a clinic uses the deployment on its own
domain, that clinic is the controller and this paragraph is wrong for it.

## What it does not hold

- No account is needed to file a case, and no account is created by filing one.
- There is no field for a name, a phone number, an address, a national ID or an insurance
  number, and the record has nowhere to put them.
- **But the free-text fields can hold anything the person types**, and a photograph can show
  anything the person photographs. That is why the page says, in both languages, to use
  fictional information only, and why the photograph line says not to photograph what you would
  not want a clinician to store.
- Nothing is sold, and nothing is shared beyond the readers named above.

## What this statement does not cover

- Encryption of each record with its own key: the application does not do it; encryption at
  rest is the platform's.
- Access logs: Cloudflare keeps request logs under its own retention, outside this document.
- Any jurisdiction-specific obligation, including Egypt's Law 151/2020 and any clinic's own
  duties. Those are the controller's to satisfy, and this page does not claim they are met.
