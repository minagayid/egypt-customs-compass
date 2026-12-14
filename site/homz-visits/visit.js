(() => {
  const supported = {'en':'English','ar':'العربية','fr':'Français','es':'Español','ru':'Русский','hi':'हिन्दी','zh-hans':'简体中文'};
  const keys = ['concern', 'timeline', 'medicines', 'questions'];
  const by = id => document.getElementById(id);
  const picker = by('language'); let active = 'en', loaded = false;
  for (const [k,name] of Object.entries(supported)) {
    const o = document.createElement('option'); o.value = k; o.textContent = name; o.lang = k; picker.append(o);
  }
  function render(lang) {
    active = Object.hasOwn(supported,lang) ? lang : 'en';
    const t = window.VISIT_COPY[active]; picker.value = active;
    document.documentElement.lang = active; document.documentElement.dir = active === 'ar' ? 'rtl' : 'ltr';
    document.title = t.title + ' · HomzDoctor';
    for (const [id,key] of [['language-label','language'],['title','title'],['warning','fictional'],['example','load'],['summary','summary'],['description','limit'],['disclaimer','disclaimer']]) by(id).textContent=t[key];
    by('home').href = active === 'en' ? '/projects/homzdoctor/' : '/' + active + '/homzdoctor/';
    const fields = by('fields'); fields.replaceChildren();
    if (loaded) for (const [i,k] of keys.entries()) {
      const d = document.createElement('dt'), v = document.createElement('dd');
      d.textContent=t.fields[i]; v.textContent=t.fixture[k]; fields.append(d,v);
    }
    by('result').hidden = !loaded;
  }
  by('example').addEventListener('click', () => { loaded = true; render(active); });
  picker.addEventListener('change', () => { const u=new URL(location.href);u.searchParams.set('lang',picker.value);history.replaceState(null,'',u);render(picker.value); });
  render((new URLSearchParams(location.search).get('lang') || 'en').toLowerCase());
})();
