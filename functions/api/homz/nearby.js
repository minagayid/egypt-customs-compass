// Where the nearest emergency department actually is.
//
// "Go to the nearest emergency department" is half an answer if the person does
// not know where it is or how far. This route answers the other half from two
// free, keyless public services: Nominatim turns an area into a point when the
// browser cannot give one, and Overpass returns the hospitals around it. Both are
// called from here rather than from the page, so the page's CSP stays 'self' and
// the person's browser is not the thing talking to OpenStreetMap.
//
// Three things this does not claim: the distance is a straight line, not a drive;
// OpenStreetMap is not a hospital directory and a missing hospital is a gap in
// the map, not a fact about the city; and nothing here books anything. The copy
// on the page says all three.
import { fail, guard, json } from './_lib.mjs';
import { countryCode, insideCountry, outsideCountryMessage } from './geo.mjs';
import { classifyFacility, rankFacilities } from './facilities.mjs';

// overpass-api.de is the reference instance and it answers "at capacity" with a
// 502 whenever its queue is full, which is often. A second instance and, failing
// both, a bounded Nominatim search mean the button keeps its promise instead of
// being a button that always fails. Only the endpoints are tried in order; the
// shape the page gets back does not change.
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
const UA = 'HomzDoctor/1.0 (atlasworkbench.pages.dev)';

async function timedJson(url, options, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal, headers: { accept: 'application/json', 'user-agent': UA, ...(options && options.headers) } });
    if (!response.ok) return { ok: false, status: response.status };
    return { ok: true, data: await response.json() };
  } catch {
    return { ok: false, status: 0 };
  } finally {
    clearTimeout(timer);
  }
}

// A usable Overpass answer is JSON with an elements array. A busy instance
// answers 502 with an HTML page, and a mirror with a broken database answers 200
// with an XML error, so the status code alone is not enough.
export function readOverpass(payload) {
  if (!payload || typeof payload !== 'object') return null;
  return Array.isArray(payload.elements) ? payload.elements : null;
}

const km = (a, b) => {
  const rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * 6371 * Math.asin(Math.sqrt(h)) * 10) / 10;
};

export async function onRequestGet({ request }) {
  try {
    const url = new URL(request.url);
    // Number(null) is 0, which is a real coordinate in the Gulf of Guinea. An
    // absent lat/lon has to be NaN or the place-name branch below never runs and
    // a search for Cairo is answered from 0,0: "the map service did not answer",
    // when in fact it was asked about the wrong place.
    const param = (name) => {
      const raw = url.searchParams.get(name);
      return raw == null || raw.trim() === '' ? NaN : Number(raw);
    };
    let lat = param('lat');
    let lon = param('lon');
    const place = String(url.searchParams.get('place') || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    // The country the search belongs to. Without it a bare district name is a
    // worldwide guess, and «الدقي» was answered from Yemen.
    const country = countryCode(url.searchParams.get('country'));
    const lang = url.searchParams.get('lang') === 'ar' ? 'ar' : 'en';
    let resolvedBy = 'browser';

    let resolvedName = '';
    if ((!Number.isFinite(lat) || !Number.isFinite(lon)) && place) {
      const geo = await timedJson(`${NOMINATIM}?q=${encodeURIComponent(place)}&format=json&limit=1&countrycodes=${country}`, { headers: { 'user-agent': UA } }, 8000);
      const hit = geo.ok && Array.isArray(geo.data) ? geo.data[0] : null;
      if (!hit) {
        // 404 keeps its old meaning here: the search ran and found nothing, which is
        // not a service that did not answer.
        return json({ ok: false, error: 'place_not_found', message: outsideCountryMessage(country, lang, place) }, 404);
      }
      lat = Number(hit.lat);
      lon = Number(hit.lon);
      // A hit outside the country is not a hospital list with a caveat, it is a
      // wrong answer. Nothing is offered from it.
      if (!insideCountry(lat, lon, country)) {
        return json({ ok: false, error: 'place_not_local', message: outsideCountryMessage(country, lang, place) }, 200);
      }
      resolvedName = String(hit.display_name || place).split(',')[0].trim();
      resolvedBy = 'place name';
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      return fail(400, 'location_required', 'This route needs a latitude and longitude, or a place name. Nothing was searched.');
    }

    const radius = 12000;
    // healthcare=hospital is how a lot of Egyptian and Indian hospitals are
    // tagged, and a query that only asks for amenity=hospital finds a thinner map
    // than the one that exists.
    const query = `[out:json][timeout:12];(nwr(around:${radius},${lat},${lon})[amenity=hospital];nwr(around:${radius},${lat},${lon})[healthcare=hospital];nwr(around:${radius},${lat},${lon})[amenity=clinic][emergency=yes];);out center 25;`;

    let elements = null;
    let source = 'OpenStreetMap · Overpass';
    for (const endpoint of OVERPASS) {
      const result = await timedJson(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: 'data=' + encodeURIComponent(query),
      }, 6000);
      const read = result.ok ? readOverpass(result.data) : null;
      if (read && read.length) { elements = read; break; }
    }

    // Both Overpass instances down: ask Nominatim for hospitals inside a box
    // around the point. It is a geocoder, not a directory, so this is a thinner
    // answer, and the page says which service the list came from.
    if (!elements) {
      const d = 0.12;
      const box = `${lon - d},${lat - d},${lon + d},${lat + d}`;
      const near = await timedJson(`${NOMINATIM}?q=hospital&format=json&limit=25&bounded=1&viewbox=${box}`, { headers: { 'user-agent': UA } }, 6000);
      const hits = near.ok && Array.isArray(near.data) ? near.data : [];
      const mapped = hits.map((h) => ({ lat: Number(h.lat), lon: Number(h.lon), tags: { name: h.display_name ? String(h.display_name).split(',')[0] : h.name } }));
      // OpenStreetMap tags plenty of single-room clinics as amenity=hospital, so a
      // list headed "nearest emergency department" opened with a dermatology
      // clinic. Those go last, and only if nothing else came back.
      const clinics = /(عياده|عيادة|clinic|polyclinic|مركز|center|centre|مختبر|\blab\b|صيدليه|صيدلية|pharmacy)/i;
      const hospitals = mapped.filter((place) => !clinics.test(String(place.tags.name || '')));
      elements = hospitals.length ? hospitals : mapped;
      if (elements.length) source = 'OpenStreetMap · Nominatim';
    }

    if (!elements || !elements.length) {
      // Two different failures with two different sentences: a search that ran
      // and found nothing is not the same as a service that did not answer, and
      // telling a person the map is down when it answered would be a lie.
      const where = resolvedName || `${lat.toFixed(3)}, ${lon.toFixed(3)}`;
      return json({
        ok: false,
        error: 'no_hospitals_nearby',
        message: `No hospitals came back within ${radius / 1000} km of ${where}. Call the emergency number instead of waiting for this.`,
        origin: { lat, lon, resolved_by: resolvedBy, name: resolvedName || null },
      }, 200);
    }

    // What each row is, before anything is shown. A pharmacy or a lab is counted
    // and kept out of the main list; a name that is only a number is dropped.
    const excluded = { pharmacy: 0, laboratory: 0, unnamed: 0 };
    const classified = [];
    for (const el of elements) {
      const center = el.center || el;
      const tags = el.tags || {};
      if (!Number.isFinite(Number(center.lat)) || !Number.isFinite(Number(center.lon))) continue;
      const facility = classifyFacility(el);
      if (!facility.keep) { excluded[facility.kind] += 1; continue; }
      classified.push({
        name: facility.name,
        kind: facility.kind,
        emergency: facility.emergency || tags.healthcare === 'hospital' ? true : null,
        lat: center.lat,
        lon: center.lon,
        km: km({ lat, lon }, { lat: center.lat, lon: center.lon }),
        phone: String(tags.phone || tags['contact:phone'] || '').slice(0, 40),
      });
    }
    const places = rankFacilities(classified).slice(0, 8);

    return json({
      ok: true,
      origin: { lat, lon, resolved_by: resolvedBy, name: resolvedName || null },
      radius_km: radius / 1000,
      places,
      excluded,
      source,
      caveat: 'Straight-line distance, not driving time. OpenStreetMap is not a hospital directory: a hospital missing from this list is a gap in the map, not a hospital that does not exist.',
    });
  } catch (error) {
    return guard(error);
  }
}
