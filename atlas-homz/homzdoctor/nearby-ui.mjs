// The emergency hospital button, and the rule that it is never silent.
//
// It was silent: on a browser with location denied, pressing the button produced no
// panel, no message and no new element. A patient in a hurry reads that as "there
// is no hospital". So the decision lives here, where it can be tested with a
// geolocation that refuses, and the page always has something to say and a field
// to type into.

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
