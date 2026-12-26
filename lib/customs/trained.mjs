// A tariff classifier trained on the schedule's own descriptions.
//
// The word lists in classify.mjs decide which lines to put in front of a reader,
// and they are good at it while the description uses the schedule's words. When
// it does not, the page used to refuse. This is the second opinion: naive Bayes
// over word pairs, trained on 10,137 published descriptions and their four-digit
// headings by tools/tariff-train/export_model.py.
//
// It predicts the heading (HS4), which is international, so the answer maps onto
// the jurisdiction's own headings by code. It never sets a rate and never picks
// a line: it says which heading the words point at, how sure it is, and the
// reader still chooses.
//
// What it is worth, measured on a held-out fifth of the same rows: 0.855 top-1
// and 0.969 top-5. Those rows are the schedule's own descriptions, which is the
// population it learned from, and that is the whole of what the figure means.
//
// Measured on real supplier titles - the 300 held-out rows of
// data/customs/benchmark/supplier-titles.jsonl, the only rows that set allows a
// reported number to use - it is worth much less: 57 of 300 top-1 (19.0%) and
// 105 of 300 top-5 (35.0%) across every band, and at confidence 0.8 and above,
// the band that is allowed to speak, 14 of 52 (26.9%). 26 December 2026.
//
// So the confidence is a gate, not a promise: the top band speaks only when the
// word classifier has nothing, and every answer says it is a guess. A customs
// heading is a legal classification and this model does not make one.

import { allows, articleFamily } from './chapter-guard.mjs';

const WORD = /[a-z]{3,}/g;

/** The features the model was trained on: words of three letters or more, plus
 *  every adjacent pair. */
export function featuresOf(text) {
  const words = String(text || '').toLowerCase().match(WORD) || [];
  const out = words.slice();
  for (let i = 0; i + 1 < words.length; i += 1) out.push(words[i] + '_' + words[i + 1]);
  return out;
}

export function createTrained(asset) {
  const index = new Map();
  (asset.vocab || []).forEach((feature, i) => index.set(feature, i));
  const bg = asset.bg || [];
  const classes = (asset.classes || []).map((c) => ({
    heading: c.heading,
    prior: c.prior,
    floor: c.floor,
    feats: new Map(c.feats || []),
  }));

  /** Ranked headings for a description, with the margin that decides whether
   *  the guess is worth showing. */
  function rank(text, k = 5) {
    const matched = [];
    for (const feature of featuresOf(text)) {
      const i = index.get(feature);
      if (i !== undefined) matched.push([i, bg[i]]);
    }
    if (!matched.length || !classes.length) return [];
    const scored = classes.map((c) => {
      let score = c.prior;
      for (const [i, b] of matched) {
        const w = c.feats.get(i);
        /* A feature this heading never uses is not free: it is scored by the
           same smoothing the model was trained with. Skipping it is what made
           the first export rank every description by prior alone. */
        score += w === undefined ? c.floor - b : w;
      }
      return { heading: c.heading, score };
    });
    scored.sort((a, b) => b.score - a.score);
    /* A heading that cannot hold the article the words describe is not a
       candidate, however sure the arithmetic is: footwear does not sit in a
       machine chapter. The total below is still taken over every class, so a
       narrowed field cannot inflate the confidence of what survives it. */
    const family = articleFamily(text);
    const eligible = scored.filter((s) => allows(family, s.heading));
    if (!eligible.length) return [];
    const margin = eligible.length > 1 ? eligible[0].score - eligible[1].score : 0;
    const top = eligible[0].score;
    let total = 0;
    for (const s of scored) total += Math.exp(s.score - top);
    return eligible.slice(0, k).map((s) => ({
      heading: s.heading,
      confidence: Math.round((Math.exp(s.score - top) / total) * 1000) / 1000,
      margin: Math.round(margin * 1000) / 1000,
    }));
  }

  return {
    rank,
    metrics: asset.metrics || null,
    rows: asset.rows || null,
    headings: classes.length,
    trainedOn: asset.trainedOn || '',
  };
}
