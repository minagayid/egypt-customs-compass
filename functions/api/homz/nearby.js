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

const OVERPASS = 'https://overpass-api.de/api/interpreter';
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
    let lat = Number(url.searchParams.get('lat'));
    let lon = Number(url.searchParams.get('lon'));
    const place = String(url.searchParams.get('place') || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    let resolvedBy = 'browser';

    if ((!Number.isFinite(lat) || !Number.isFinite(lon)) && place) {
      const geo = await timedJson(`${NOMINATIM}?q=${encodeURIComponent(place)}&format=json&limit=1`, { headers: { 'user-agent': UA } }, 8000);
      const hit = geo.ok && Array.isArray(geo.data) ? geo.data[0] : null;
      if (!hit) return fail(404, 'place_not_found', 'That place could not be found. Try the city or the district.');
      lat = Number(hit.lat);
      lon = Number(hit.lon);
      resolvedBy = 'place name';
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      return fail(400, 'location_required', 'This route needs a latitude and longitude, or a place name. Nothing was searched.');
    }

    const radius = 12000;
    const query = `[out:json][timeout:12];(nwr(around:${radius},${lat},${lon})[amenity=hospital];nwr(around:${radius},${lat},${lon})[amenity=clinic][emergency=yes];);out center 25;`;
    const result = await timedJson(OVERPASS, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'data=' + encodeURIComponent(query),
    }, 14000);

    if (!result.ok) {
      return json({
        ok: false,
        error: 'lookup_failed',
        message: 'The map service did not answer, so no hospitals were listed. Call the emergency number instead of waiting for this.',
        origin: { lat, lon, resolved_by: resolvedBy },
      }, 502);
    }

    const places = (Array.isArray(result.data && result.data.elements) ? result.data.elements : [])
      .map((el) => {
        const center = el.center || el;
        const tags = el.tags || {};
        return {
          name: String(tags.name || tags['name:en'] || tags['name:ar'] || 'Unnamed hospital').slice(0, 120),
          lat: center.lat,
          lon: center.lon,
          km: km({ lat, lon }, { lat: center.lat, lon: center.lon }),
          emergency: tags.emergency === 'yes' || tags.healthcare === 'hospital' ? true : null,
          phone: String(tags.phone || tags['contact:phone'] || '').slice(0, 40),
        };
      })
      .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon))
      .sort((a, b) => a.km - b.km)
      .slice(0, 8);

    return json({
      ok: true,
      origin: { lat, lon, resolved_by: resolvedBy },
      radius_km: radius / 1000,
      places,
      source: 'OpenStreetMap · Overpass',
      caveat: 'Straight-line distance, not driving time. OpenStreetMap is not a hospital directory: a hospital missing from this list is a gap in the map, not a hospital that does not exist.',
    });
  } catch (error) {
    return guard(error);
  }
}
