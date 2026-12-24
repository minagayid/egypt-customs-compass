# USPTO Open Data Portal: the request and the field mapping, ready before the key

Written on 24 December 2026 from the portal's own documentation, so the moment an API key
exists the patent search can be wired without another round of reading. Nothing here has been
called with a key yet; every endpoint below answers 401 without one.

## What it is

The Patent File Wrapper search: "all patent application bibliographic/front page and patent
relevant data fields", refreshed daily, United States only. It is a real search over real
records, and it is the only register whose terms allow automated search and whose access is a
free account.

## Access

- A USPTO.gov account, verified with ID.me, with multi-factor authentication.
- Four profile fields, required since 18 August 2026: Job Title, Organization Name,
  Organization Type, Intended Use. Keys were deactivated for accounts that left them empty.
- The key appears on the ODP "Manage API Key" page to a signed-in user, so it can be collected
  from the browser and never needs to pass through a chat.
- The key travels in an `x-api-key` header.

## The request

Simplified syntax, GET:

```
GET https://api.uspto.gov/api/v1/patent/applications/search?q=<query>&offset=0&limit=25
x-api-key: <key>
```

The query language is field-scoped name/value pairs, with wildcards and ranges:

```
q=applicationMetaData.inventionTitle:solar* AND applicationMetaData.inventionTitle:soiling
q=applicationMetaData.inventionTitle:Apple* AND applicationMetaData.filingDate:[2021-01-01 TO 2022-12-01]
q=Utility
```

A bare term with no field searches across the application data. Advanced syntax is a POST with
`{"q": ..., "filters": [{"name": ..., "value": [...]}], "rangeFilters": [{"field": ...,
"valueFrom": ..., "valueTo": ...}], ...}`, backed by OpenSearch, and is what to use if the
simplified form cannot express the query.

Paging is `offset` and `limit`. The exact ceiling per request is not stated on the page read
here; treat 25 to 100 as the working range and page with offset.

## The mapping

| What the page shows | Field in the response |
| --- | --- |
| Title | `applicationMetaData.inventionTitle` |
| Patent number | `applicationMetaData.patentNumber` (granted) or `applicationNumberText` (application) |
| Publication number | `applicationMetaData.earliestPublicationNumber` |
| Date | `applicationMetaData.grantDate`, else `earliestPublicationDate`, else `filingDate` |
| Assignee / applicant | `applicationMetaData.firstApplicantName` |
| Inventor | `applicationMetaData.firstInventorName` |
| Type | `applicationMetaData.applicationTypeLabelName` (Utility, Design, …) |
| Link | `https://patents.google.com/patent/US<patentNumber>` |

`patentNumber` is null on an application that has not been granted, so the number shown has to
fall back to the application number, and the record has to say which one it is. That is the
same rule as everywhere else on this site: a record says what it is.

## The gap: no abstract

The Patent File Wrapper search carries bibliographic and front-page fields. Its response schema
does not contain an abstract: the word does not appear anywhere in the API documentation page,
across 38,936 characters of field descriptions. So a search here returns title, number, dates,
applicant and inventor, and no description.

The description has to come from the document itself, and there is exactly one register whose
rules allow us to read a document page: Google Patents explicitly allows `/patent/` in its
robots.txt (`Allow: /patent/`) while disallowing its search path. So the shape that stays
inside every rule is:

1. search at USPTO with the key, which is a search the terms permit;
2. for each hit, read `https://patents.google.com/patent/US<number>/en`, which is a document
   page the terms permit, and take the abstract from `<section itemprop="abstract">` (482
   words on US10720882B2) and the opening of the description;
3. for European numbers, the EPO Publication Server answers keyless, as the number box already
   does.

That is one request per record for the descriptions, so the page should enrich the first few
records only, say which ones carry a description, and link the rest.

## What this cannot do

- United States only. An Egyptian or a European search is not answered here.
- No full-text search of the description; the searchable fields are the front page ones.
- No abstract from this source, per the section above.
