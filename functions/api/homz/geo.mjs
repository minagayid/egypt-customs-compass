// Which country a place search belongs to.
//
// Nominatim is a worldwide geocoder with no bias, so «الدقي» on its own came back
// as a point in Yemen, and the page offered a health centre 9.7 km away in another
// country with a straight-line caveat underneath that made it look checked. On an
// emergency path that is worse than showing nothing: the person is told where to
// go, and it is the wrong country.
//
// Two guards, both here so they can be tested without a network: the search is
// asked for one country, and an origin that lands outside that country is refused
// before any hospital is offered.
export const COUNTRIES = {
  eg: { name: { en: 'Egypt', ar: 'مصر' }, bbox: { south: 22, west: 24.5, north: 31.9, east: 37 } },
  gb: { name: { en: 'the UK', ar: 'بريطانيا' }, bbox: { south: 49.8, west: -8.7, north: 61, east: 2.1 } },
  us: { name: { en: 'the US', ar: 'أمريكا' }, bbox: { south: 24, west: -125, north: 49.5, east: -66.9 } },
  ca: { name: { en: 'Canada', ar: 'كندا' }, bbox: { south: 41.6, west: -141, north: 83.2, east: -52.6 } },
  au: { name: { en: 'Australia', ar: 'أستراليا' }, bbox: { south: -44, west: 112.9, north: -10.6, east: 154 } },
};

// The site's own country unless the caller says otherwise. A two-letter code that
// is not in the table falls back to Egypt rather than to no bias at all.
export const DEFAULT_COUNTRY = 'eg';

export function countryCode(value) {
  const code = String(value == null ? '' : value).trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(COUNTRIES, code) ? code : DEFAULT_COUNTRY;
}

export function countryName(code, lang = 'en') {
  const entry = COUNTRIES[countryCode(code)];
  return entry.name[lang === 'ar' ? 'ar' : 'en'];
}

export function insideCountry(lat, lon, code) {
  const { bbox } = COUNTRIES[countryCode(code)];
  const y = Number(lat);
  const x = Number(lon);
  if (!Number.isFinite(y) || !Number.isFinite(x)) return false;
  return y >= bbox.south && y <= bbox.north && x >= bbox.west && x <= bbox.east;
}

// What a person is told when the name they typed resolves to somewhere else. It
// does not name the country the geocoder picked: telling a patient in a hurry that
// their district is in Yemen is noise, and the fix is a more specific search.
export function outsideCountryMessage(code, lang = 'en', place = '') {
  const country = countryName(code, lang);
  if (lang === 'ar') {
    const where = place ? `«${place}»` : 'المكان ده';
    return `${where} مش عرفناه جوّه ${country}. اكتب المنطقة ومعاها المدينة أو المحافظة، زي «الدقي، الجيزة»، وجرّب تاني. متسافرش على أساس النتيجة دي.`;
  }
  const where = place ? `"${place}"` : 'That place';
  return `${where} was not located inside ${country}. Add the city or the governorate, for example "Dokki, Giza", and try again. Do not travel on the strength of this result.`;
}
