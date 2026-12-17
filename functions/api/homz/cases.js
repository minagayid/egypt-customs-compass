import {
  BadInput, medicineProvenance, StoreMissing, caseSummary, completeness, getKV, interpretLabs, json, lookupMedicines,
  publicCase, putCase, putImage, randomId, randomToken, readJson, sameOrigin, sha256Hex,
  validateImages, validateIntake, validateLabs, fail, guard,
} from './_lib.mjs';
import { screen } from './redflags.mjs';
import { readStory } from './story-parse.mjs';

// Create a case: validate, interpret the labs, resolve the medicines, store it.
export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin submissions are not accepted.');
  try {
    getKV(env);
    const body = await readJson(request);
    const intake = validateIntake(body.intake);
    const labsInput = validateLabs(body.labs);
    const images = await validateImages(body.images);
    // Screening runs on the person's own words, before anything else about the
    // case is built, and its verdict is stored with the case rather than shown
    // once and forgotten.
    const story = intake.story || intake.main;
    const triage = screen(story, { age: intake.age });
    const storyRead = readStory(story);
    const labs = labsInput.length ? interpretLabs(labsInput, intake) : null;
    const meds = intake.meds.length ? await lookupMedicines(intake.meds) : { rows: [], interactions: [], steps: [] };

    const id = randomId();
    const token = randomToken(24);
    const now = new Date().toISOString();
    const provenance = [
      { step: 'intake', source: 'the sentence you wrote', at: now, ok: true, detail: 'validated on the server' },
      { step: 'red-flags', source: 'fixed warning-pattern list, Arabic and English', at: now, ok: true, detail: triage.level + ' · ' + triage.matches.length + ' pattern' + (triage.matches.length === 1 ? '' : 's') },
      { step: 'labs', source: 'typical adult reference intervals', at: now, ok: Boolean(labs), detail: labs ? labs.rows.length + ' values interpreted' : 'no values supplied' },
      ...medicineProvenance(meds.steps, now),
      { step: 'images', source: 'uploaded photographs', at: now, ok: images.length > 0, detail: images.length + ' stored' },
    ];

    const record = {
      id,
      token_hash: await sha256Hex(token),
      created_at: now,
      updated_at: now,
      revision: 1,
      status: 'waiting',
      intake,
      triage,
      story_read: storyRead,
      labs,
      medicines: meds,
      images: images.map(({ data, ...rest }) => rest),
      completeness: completeness(intake, labsInput, images),
      provenance,
      review: null,
      review_history: [],
    };
    for (let i = 0; i < images.length; i++) await putImage(env, id, i, images[i].data, images[i].mime);
    await putCase(env, record);
    return json({ id, token, case: publicCase(record), summary: caseSummary(record) }, 201);
  } catch (error) {
    return guard(error);
  }
}
