// The request the page makes, in one place, so the same code runs in a test and
// behind the route.

import { buildAnswer } from './estimate.mjs';
import { fetchProductPage } from './extract.mjs';
import { describeImage } from './vision.mjs';

const MAX_TEXT = 2000;

function kindOf(body) {
  if (body.kind) return body.kind;
  const input = String(body.input || '').trim();
  if (body.image) return 'image';
  if (/^https?:\/\//i.test(input)) return 'link';
  if (/^\d{4,10}(?:[.\s-]?\d{2}){0,3}$/.test(input)) return 'code';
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
  const currency = String(body.value?.currency || 'EGP').toUpperCase();
  if (currency !== 'EGP') {
    return {
      ok: false,
      error: {
        code: 'currency_not_supported',
        message: 'the customs value has to be in EGP: the published rates are percentages, and the exchange rate a declaration uses is set by the authority, not by this tool',
        needs: 'either the value in EGP, or the rate the declaration will use, with its date',
      },
    };
  }

  const kind = kindOf(body);
  const input = String(body.input || '').trim();
  const values = {
    invoice: Number(body.value?.invoice || 0),
    freight: Number(body.value?.freight || 0),
    insurance: Number(body.value?.insurance || 0),
    quantity: Number(body.quantity?.value ?? body.quantity ?? 0),
    currency: body.value?.currency || 'EGP',
  };
  const origin = body.origin ? String(body.origin).trim().toUpperCase() : null;
  const top = Math.min(Math.max(Number(body.top || 5), 1), 10);

  let read = { kind };
  let text = input;
  let cls;

  if (kind === 'image') {
    const described = await (deps.describeImage || describeImage)(body.image, env);
    if (!described.ok) {
      return { ok: false, error: { code: 'image_not_read', message: described.reason, needs: described.needs || null } };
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
          message: 'nothing in the published schedule matches that description closely enough to put a line in front of you',
          headings: cls.headings || [],
        },
        read,
      };
    }
    const first = cls.candidates[0];
    const ch = first.code.slice(0, 2);
    const data = await deps.getChapter(ch);
    line = data.lines.find((l) => l.code === first.code);
    candidates = cls.candidates.map((c) => ({
      code: c.code, description_ar: c.ar, duty: c.duty?.raw ?? null, vat: c.vat?.raw ?? null,
      score: c.score, matched_terms: c.matched?.slice(0, 8) || [],
    }));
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
    ...buildAnswer({ line, values, classification, read, origin }),
  };
}
