// The emergency hospital button, and the rule that it is never silent.
//
// It was silent: on a browser with location denied, pressing the button produced no
// panel, no message and no new element. A patient in a hurry reads that as "there
// is no hospital". So the decision lives here, where it can be tested with a
// geolocation that refuses, and the page always has something to say and a field
// to type into.

const esc = (value) => String(value == null ? '' : value)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function locationReason(error) {
  const code = error && typeof error.code === 'number' ? error.code : 0;
  if (code === 1) return 'denied';
  if (code === 3) return 'timeout';
  return 'unavailable';
}

export function locationMessage(lang, reason) {
  const tail = lang === 'ar'
    ? 'اكتب المنطقة أو علامة قريبة تحت، وهندوّر على أقرب استقبالات الطوارئ حواليها.'
    : 'Type an area or a landmark below and this will look for emergency departments around it.';
  const head = {
    denied: lang === 'ar' ? 'المتصفح ما شاركش مكانك.' : 'Your browser did not share your location.',
    unavailable: lang === 'ar' ? 'المكان مش متاح على الجهاز ده.' : 'Your location is not available on this device.',
    timeout: lang === 'ar' ? 'معرفة مكانك خدت وقت أطول من اللازم.' : 'Finding your location took too long.',
    unsupported: lang === 'ar' ? 'المتصفح ده مش بيدعم مشاركة المكان.' : 'This browser cannot share a location.',
  }[reason] || (lang === 'ar' ? 'معرفناش نحدد مكانك.' : 'Your location could not be read.');
  return `${head} ${tail}`;
}

// A location answer that always arrives: the browser's callback, or our own timer,
// whichever comes first. A browser that calls back neither way is exactly the
// silence this replaced.
export function askLocation(geolocation, { timeoutMs = 9000, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  return new Promise((resolve) => {
    let settled = false;
    let timer = null;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimer(timer);
      resolve(value);
    };
    timer = setTimer(() => finish({ ok: false, reason: 'timeout' }), timeoutMs);
    if (!geolocation || typeof geolocation.getCurrentPosition !== 'function') {
      finish({ ok: false, reason: 'unsupported' });
      return;
    }
    try {
      geolocation.getCurrentPosition(
        (position) => finish({
          ok: true,
          lat: position && position.coords ? position.coords.latitude : null,
          lon: position && position.coords ? position.coords.longitude : null,
        }),
        (error) => finish({ ok: false, reason: locationReason(error) }),
        { timeout: timeoutMs, maximumAge: 120000, enableHighAccuracy: false },
      );
    } catch {
      finish({ ok: false, reason: 'unavailable' });
    }
  });
}

// A place typed into the field, cleaned for the query: refused when it is empty so
// the button says something instead of doing nothing.
export function placeQuery(value) {
  const text = String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  return text.length >= 2 ? text.slice(0, 80) : '';
}

// What each row is, said on the row. The list is under a heading that says these
// are emergency departments, so a row that is a clinic, or a place the map does not
// confirm as a hospital at all, has to say so itself.
export function facilityLabel(kind, lang = 'en') {
  const labels = {
    hospital: { en: 'Hospital', ar: 'مستشفى' },
    oncology: { en: 'Cancer centre', ar: 'مركز أورام' },
    clinic: { en: 'Clinic', ar: 'عيادة' },
    unknown: { en: 'Not confirmed as a hospital', ar: 'مش متأكدين إنه مستشفى' },
    pharmacy: { en: 'Pharmacy', ar: 'صيدلية' },
    laboratory: { en: 'Laboratory', ar: 'معمل' },
  };
  const entry = labels[kind] || labels.unknown;
  return entry[lang === 'ar' ? 'ar' : 'en'];
}

// What the panel shows for an answer from the nearby route.
//
// The page dropped a good answer on the floor: the request came back with a place
// name, a distance and a caveat, and the panel stayed empty because the case view
// had been re-rendered underneath it while the request was in flight. So the
// decision of what the panel says is made here, from the answer alone, and the page
// paints whatever this returns.
export function nearbyView(result, lang = 'en', place = '') {
  const ar = lang === 'ar';
  const where = place ? (ar ? `«${place}»` : `"${place}"`) : (ar ? 'المكان ده' : 'that place');
  const message = (text, bad = true) => ({ kind: 'message', note: text, bad, places: [], caveat: '', placeValue: place });

  if (!result || typeof result !== 'object') {
    return message(ar ? 'قائمة المستشفيات ما رجعتش. اتصل بالرقم فوق.' : 'The hospital list did not come back. Call the number above.');
  }
  if (result.error === 'place_not_local' || result.error === 'place_not_found') {
    return message(ar
      ? `${where} مش عرفناه جوّه البلد. اكتب المنطقة ومعاها المدينة أو المحافظة، زي «الدقي، الجيزة». متسافرش على أساس النتيجة دي.`
      : `${where} was not located in this country. Add the city or the governorate, for example "Dokki, Giza". Do not travel on the strength of this result.`);
  }
  if (result.ok === false) {
    return message(result.message || (ar ? 'مفيش مستشفيات رجعت للمكان ده. اتصل بالرقم فوق.' : 'No hospitals came back for that place. Call the number above.'));
  }
  const places = (Array.isArray(result.places) ? result.places : [])
    .filter((p) => p && Number.isFinite(Number(p.km)))
    .map((p) => ({
      name: String(p.name || ''),
      kind: p.kind || 'unknown',
      emergency: Boolean(p.emergency),
      km: Number(p.km),
      lat: Number(p.lat),
      lon: Number(p.lon),
    }));
  if (!places.length) {
    return message(ar ? 'مفيش مستشفيات ظاهرة حوالين المكان ده على الخريطة. اتصل بالرقم فوق.' : 'No hospitals came back for that area on the map. Call the number above.');
  }
  return {
    kind: 'places',
    note: '',
    bad: false,
    places,
    origin: result.origin || null,
    source: result.source || '',
    // What was kept out of the list, so the page can say so instead of pretending
    // the map had nothing else.
    excluded: result.excluded || null,
    // The caveat is a safety line, so an Arabic reader gets it in Arabic: the
    // route's own copy is English, and printing English under an Arabic hospital
    // list is the same fault as printing nothing.
    caveat: ar
      ? 'المسافة على الخط المستقيم، مش زمن السواقة. الخريطة مش دليل مستشفيات: مستشفى مش ظاهر هنا معناه ناقص في الخريطة، مش إنه مش موجود.'
      : (result.caveat || 'Straight-line distance, not driving time. OpenStreetMap is not a hospital directory: a hospital missing from this list is a gap in the map, not a hospital that does not exist.'),
    placeValue: place,
  };
}

// The panel itself, as markup, so the thing that was empty can be tested rather
// than described. A place name, its distance and the caveat all have to be in here
// when the route answered with them.
export function nearbyPanelHtml(view, lang = 'en') {
  if (!view) return '';
  const ar = lang === 'ar';
  // Arabic-Indic digits and the Arabic decimal separator, the same way the rest of
  // the Arabic page writes a number.
  const digits = (value) => (ar
    ? String(value).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]).replace('.', '٫')
    : String(value));
  if (view.kind !== 'places') {
    return `<p class="sub"${view.bad ? ' data-bad="1"' : ''}>${esc(view.note)}</p>`;
  }
  const latin = view.places.filter((place) => !/[\u0600-\u06ff]/.test(place.name));
  const leftOut = view.excluded && (Number(view.excluded.pharmacy) || 0) + (Number(view.excluded.laboratory) || 0) > 0;
  return `<ul class="hd-places">${view.places.map((place) => `<li>
    <b${/[\u0600-\u06ff]/.test(place.name) ? '' : ' dir="ltr" lang="en"'}>${esc(place.name)}</b>
    <div class="hd-place-meta">
      <span class="tag" data-kind="${esc(place.kind)}">${esc(facilityLabel(place.kind, lang))}</span>
      <span class="sub">${esc(digits(place.km))} ${esc(ar ? 'كم' : 'km')}</span>
      <a class="sub" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place.lat + ',' + place.lon)}" target="_blank" rel="noopener noreferrer">${esc(ar ? 'الطريق' : 'Directions')}</a>
    </div>
  </li>`).join('')}</ul>
  ${leftOut ? `<p class="sub">${esc(ar
    ? 'فيه صيدليات أو معامل قريبة منك ما اتعرضتش هنا، لأنها مش أماكن علاج. اتصل بالرقم فوق أو روح أقرب مستشفى.'
    : 'Pharmacies and laboratories near you are left out of this list: they cannot treat an emergency. Call the number above or go to the nearest hospital.')}</p>` : ''}
  ${ar && latin.length ? `<p class="sub">الأسماء اللي بالإنجليزية مكتوبة زي ما هي على الخريطة.</p>` : ''}
  <p class="sub">${esc(view.caveat)}</p>`;
}
