// The request the page makes, in one place, so the same code runs in a test and
// behind the route.

import { buildAnswer } from './estimate.mjs';
import { fetchProductPage } from './extract.mjs';
import { describeImage } from './vision.mjs';

const MAX_TEXT = 2000;

/* A code as the authority prints it, and as the page cites it. The declaration groups
   the digits 39/26/90/90/15; a broker writes 3926.90.90.15; the plain ten digits are the
   same line. Whatever the separators, the digits are the code. */
const CODE_SEPARATORS = /[\s.\-/]/g;
const CODE_ONLY = /^[\d\s.\-/]+$/;

function looksLikeCode(input) {
  if (!CODE_ONLY.test(input)) return false;
  return /^\d{4,10}$/.test(input.replace(CODE_SEPARATORS, ''));
}

function kindOf(body) {
  const input = String(body.input || '').trim();
  if (body.image) return 'image';
  /* A tariff code with its dots and spaces is still a code. The page posts kind=text
     for whatever is typed in the one box, so "8504.40.90.10" pasted from a broker's
     email was read as a description and came back no_match, while the same digits
     without separators answered the line. Digits cannot be a description. */
  if (body.kind === 'text' && looksLikeCode(input)) return 'code';
  if (body.kind) return body.kind;
  if (/^https?:\/\//i.test(input)) return 'link';
  if (looksLikeCode(input)) return 'code';
  return 'text';
}

export async function handleEstimate(body, deps) {
  const { classifier, env = {} } = deps;

  const jurisdiction = String(body.jurisdiction || 'EG').toUpperCase();
  if (jurisdiction !== 'EG') {
    return {
      ok: false,
      error: {
        code: 'jurisdiction_not_ready',
        message: `only Egypt is loaded with both a duty rate and a VAT rate per line, so only Egypt can give an amount`,
        needs: 'for another country: its duty rate, its import VAT or sales tax and what that tax is charged on, and which origin column applies',
      },
    };
  }
  /* The money has to end up in EGP, because every published rate is a
     percentage of the customs value. A value given in another currency is
     converted here, at a reference rate read live when the request arrives, and
     the rate travels back with the answer so the page can print it and its
     date. A value given in another currency is never converted at a rate
     nobody can name: no rate, no answer. */
  const currency = String(body.value?.currency || 'EGP').toUpperCase();
  const given = {
    invoice: Number(body.value?.invoice || 0),
    freight: Number(body.value?.freight || 0),
    insurance: Number(body.value?.insurance || 0),
  };
  let fx = null;
  let values = { ...given, currency: 'EGP' };
  if (currency !== 'EGP') {
    const resolved = typeof deps.resolveFx === 'function' ? await deps.resolveFx(currency, 'EGP') : null;
    const rate = resolved && resolved.ok ? Number(resolved.rate) : 0;
    if (!(rate > 0)) {
      return {
        ok: false,
        error: {
          code: 'fx_unavailable',
          message: `the value was given in ${currency} and no live reference rate could be read, so nothing was converted and no amount is shown`,
          needs: 'either the value in EGP, or a moment when the rate source answers, or the rate the declaration will use, with its date',
          tried: resolved && resolved.error ? resolved.error.tried || null : null,
        },
      };
    }
    const conv = (v) => Math.round(v * rate * 100) / 100;
    values = {
      invoice: conv(given.invoice),
      freight: conv(given.freight),
      insurance: conv(given.insurance),
      currency: 'EGP',
    };
    fx = {
      base: currency,
      quote: 'EGP',
      rate,
      as_of: (resolved && resolved.as_of) || null,
      fetched_at: (resolved && resolved.fetched_at) || null,
      source: resolved && resolved.source
        ? { name: resolved.source.name, url: resolved.source.url, licence: resolved.source.licence, attribution: resolved.source.attribution || null }
        : null,
      given,
      converted: { invoice: values.invoice, freight: values.freight, insurance: values.insurance },
    };
  }
  values.quantity = Number(body.quantity?.value ?? body.quantity ?? 0);

  const kind = kindOf(body);
  const input = String(body.input || '').trim();
  const origin = body.origin ? String(body.origin).trim().toUpperCase() : null;
  const top = Math.min(Math.max(Number(body.top || 5), 1), 10);

  let read = { kind };
  let text = input;
  let cls;

  if (kind === 'image') {
    const described = await (deps.describeImage || describeImage)(body.image, env);
    if (!described.ok) {
      return { ok: false, error: { code: 'image_not_read', message: described.reason, needs: described.needs || null, ...(described.cause ? { cause: described.cause } : {}) } };
    }
    read = { kind: 'image', text_used: described.description, provider: described.provider };
    cls = await classifier.byText(described.description, { topLines: top });
  } else if (kind === 'link') {
    const page = await (deps.fetchPage || fetchProductPage)(input);
    if (!page.ok) {
      return { ok: false, error: { code: 'link_not_read', message: page.reason, url: input } };
    }
    read = {
      kind: 'link', url: input, title: page.page.title, brand: page.page.brand,
      price: page.page.price, currency: page.page.currency, text_used: page.page.text,
    };
    cls = await classifier.byText(page.page.text, { topLines: top });
  } else if (kind === 'code') {
    cls = await classifier.byCode(input);
  } else {
    if (!input) return { ok: false, error: { code: 'empty', message: 'nothing was given to classify' } };
    if (input.length > MAX_TEXT) return { ok: false, error: { code: 'too_long', message: `describe it in ${MAX_TEXT} characters or fewer` } };
    read = { kind: 'text', text_used: input };
    cls = await classifier.byText(input, { topLines: top });
  }

  // ---- pick the line -------------------------------------------------------
  let line = null;
  let candidates = [];

  if (kind === 'code') {
    if (cls.status === 'code' || cls.status === 'code_prefix') {
      const lines = cls.lines || [];
      // A bare heading returns every line under it; the first is the answer and
      // the rest are shown, because a heading alone does not pick a line.
      line = lines[0];
      candidates = lines.slice(0, top).map((l) => ({
        code: l.code, description_ar: l.ar, duty: l.duty?.raw ?? null, vat: l.vat?.raw ?? null,
      }));
      if (lines.length > 1) {
        return {
          ok: true,
          needs_choice: true,
          message: `${lines.length} published lines sit under ${input}. Pick one, or describe the product and let the engine narrow it.`,
          candidates,
          read,
        };
      }
    } else {
      return { ok: false, error: { code: cls.status, message: `no published line for ${input}`, chapter: cls.chapter || null } };
    }
  } else {
    if (!cls.candidates || !cls.candidates.length) {
      return {
        ok: false,
        error: {
          code: 'no_match',
          /* When the classifier can name the product the sentence was about, the
             refusal says which word it could not place. "That could not be read
             as a product" leaves a reader with nothing to change; the word does. */
          message: cls.head
            ? `nothing in the published schedule is described as "${cls.head}"`
            : 'nothing in the published schedule matches that description closely enough to put a line in front of you',
          head: cls.head || null,
          headings: cls.headings || [],
        },
        read,
      };
    }
    candidates = cls.candidates.map((c) => ({
      code: c.code, description_ar: c.ar, duty: c.duty?.raw ?? null, vat: c.vat?.raw ?? null,
      score: c.score, matched_terms: c.matched?.slice(0, 8) || [],
    }));
    /* Words that fit several published lines at different rates are not a line.
       Settling on the top score here is how "paracetamol 500 mg, 120 boxes, from
       China" came back as wooden cable reels with a number under it: a confident
       wrong line is worse than an honest refusal, because the reader has no
       reason to doubt it. The candidates go back with the words that matched, so
       the page can ask which one it is. */
    if (cls.status === 'ambiguous') {
      return {
        ok: true,
        needs_choice: true,
        message: 'That description fits more than one published line, so no line is being put in front of you as the answer. Pick the one that is the product, or say what it is made of and what it is used for.',
        candidates,
        classification: {
          status: cls.status,
          confidence: cls.confidence ?? null,
          alternatives: candidates.slice(1),
          alias_hits: cls.aliasHits || [],
          headings: (cls.headings || []).slice(0, 4),
        },
        read,
      };
    }
    const first = cls.candidates[0];
    const ch = first.code.slice(0, 2);
    const data = await deps.getChapter(ch);
    line = data.lines.find((l) => l.code === first.code);
  }

  const classification = {
    status: cls.status,
    confidence: cls.confidence ?? null,
    alternatives: candidates.slice(1),
    alias_hits: cls.aliasHits || [],
    headings: (cls.headings || []).slice(0, 4),
  };

  return {
    ok: true,
    ...buildAnswer({ line, values, classification, read, origin, fx }),
  };
}
