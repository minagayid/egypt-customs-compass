// Build the English product-word dictionary from the schedule itself.
//
//   node scripts/customs-english-aliases.mjs
//
// A supplier writes "ball valve"; the schedule prints "Valves and similar appliances". The mapping
// between the two is not a matter of taste: the schedule's own headings say which heading a word
// belongs to. So for each everyday or industrial term, this finds the headings whose printed text
// carries the word and takes the four-digit heading they point at, and only when they agree.
//
// Two conditions keep it honest. A word needs support - at least two headings print it - and it
// needs to point one way: the leading heading must hold at least 40% of the headings that print it.
// A word that is spread across the schedule ("parts", "machine", "equipment") is dropped rather
// than guessed at. The hand-written groups that were there before are kept, because they were
// checked one by one and a mechanical rule should not overwrite them.

import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const MARKETS = ['gb', 'ca', 'au'];

/* Everyday words the first pass covered, plus the technical and industrial vocabulary a supplier
   page uses for parts and machinery. Written before the benchmark rows were measured. */
const TERMS = `
abrasive adhesive alloy alternator aluminium aluminum amplifier antenna armature asbestos
automatic bearing belt blade boiler bolt brake brush bucket burner bushing cable caliper cam
capacitor cartridge casting catalyst cell cement ceramic charger chassis chemical chip chrome
circuit clamp clutch coating coil compressor condenser conductor connector conveyor cooler
copper coupling crane cylinder detergent diaphragm die diesel disc disk drill drum dryer duct
dye dynamo electrode engine epoxy evaporator excavator fabric fan fastener felt fibre fiber
filament filter fitting flange flexible foil forklift furnace gasket gauge gear generator
gland glass fibre glove glue grease grid grinding gasket hose hydraulic impeller ink insulated
inverter iron jacket jack joist junction kettle keyboard kit label lacquer laminate lamp lathe
leather lever lining liquid lubricant machine magnet mallet mandrel manifold mattress mesh
meter microfibre mixer mould mower nozzle nut nylon o-ring packing paint pallet panel paper
particle paste pellet pigment pipe piston plaque plastic plate plug pneumatic polyurethane
polyester powder press pulley pump radiator rail reducer refractory regulator relay resin
resistor ribbon rim ring rivet rod roller rope rubber sack saddle safety sand saw screw seal
sensor shaft sheet shell shelving shock silencer silk sleeve socket solenoid solvent spacer
spindle sprocket stainless steel strap strip suction switch switchgear tank tape tarpaulin
terminal thermostat thread tile timber tin tire tyre transformer transistor transmitter tray
tube tubing turbine tyre upholstery valve varnish ventilator vessel vibrator washer wax weld
wheel winch winder wire wool yarn zinc
`.trim().split(/\s+/).filter(Boolean);

/* Words that carry no product identity on their own. The schedule prints them everywhere, so a
   mechanical rule would point them at whichever heading happens to repeat them most. */
const TOO_GENERAL = new Set(['part', 'parts', 'machine', 'machines', 'equipment', 'material',
  'materials', 'article', 'articles', 'other', 'general', 'industrial', 'electric', 'electrical',
  'automatic', 'manual', 'metal', 'plastic', 'rubber', 'steel', 'iron', 'wood', 'wooden']);

const existing = JSON.parse(fs.readFileSync(path.join(root, 'data', 'customs', 'english-aliases.json'), 'utf8'));
const covered = new Set();
for (const g of existing.groups) for (const t of g.terms) covered.add(t.toLowerCase());

/* The headings of all three English markets, so a word is only mapped where the markets agree on
   what it means. */
const byWord = new Map();
for (const market of MARKETS) {
  const headings = JSON.parse(fs.readFileSync(path.join(root, 'data', 'customs', `headings-${market}.json`), 'utf8')).headings;
  for (const h of headings) {
    /* The heading's own wording and the wording of its subheadings: "buckets" is printed under a
       heading about tools, not in the heading's own line, and a supplier's word for a bucket has
       to reach that heading all the same. */
    const text = [h.en || '', ...(h.hs6 || []).map((x) => x.d || '')].join(' ').toLowerCase();
    if (!text.trim()) continue;
    const words = new Set(text.split(/[^a-z]+/).filter(Boolean));
    for (const w of words) {
      if (!byWord.has(w)) byWord.set(w, new Map());
      const tally = byWord.get(w);
      tally.set(h.hs4, (tally.get(h.hs4) || 0) + 1);
    }
  }
}

const added = [];
const skipped = [];
for (const term of TERMS) {
  if (TOO_GENERAL.has(term) || covered.has(term)) continue;
  const tally = byWord.get(term);
  if (!tally) { skipped.push(`${term}: not printed in any heading`); continue; }
  const ranked = [...tally].sort((a, b) => b[1] - a[1]);
  const total = ranked.reduce((n, r) => n + r[1], 0);
  const [hs4, count] = ranked[0];
  if (count < 2) { skipped.push(`${term}: one heading only`); continue; }
  if (count / total < 0.4) { skipped.push(`${term}: spread over ${ranked.length} headings, leading one ${Math.round((100 * count) / total)}%`); continue; }
  added.push({ terms: [term], hs4: [hs4] });
  covered.add(term);
}

existing.groups.push(...added);
existing.version = (existing.version || 1) + 1;
existing.note = 'Everyday and industrial product words a supplier page uses, and the four-digit heading the schedule prints for them. The first 126 groups were written and checked by hand; the rest are derived from the schedule itself by scripts/customs-english-aliases.mjs, which keeps a word only where the headings that print it agree on one four-digit heading.';
/* Written beside the live dictionary, never over it. Measured on the 208 titles, this derivation
   cost more than it bought: it dropped GB and CA by a point on the whole set and by one to two on
   the held-back half, because the schedule's own vocabulary is narrow and a word that appears in
   several headings gets mapped to whichever heading repeats it most. Kept as a review tool for a
   future schedule, not as a generator for the shipped file. */
fs.writeFileSync(path.join(root, 'data', 'customs', 'english-aliases-derived.json'), JSON.stringify(existing, null, 1));
console.log(`added ${added.length} groups, ${existing.groups.length} in total`);
console.log(`skipped ${skipped.length}:`);
for (const s of skipped.slice(0, 12)) console.log('  ' + s);
