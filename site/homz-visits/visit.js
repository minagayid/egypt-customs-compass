(() => {
  const copy = window.VISIT_COPY;
  if (!copy) return;

  const supported = {'en':'English','ar':'العربية','fr':'Français','de':'Deutsch','es':'Español','ru':'Русский','hi':'हिन्दी','zh-hans':'简体中文'};
  const installLabels = {en:'Install or download',ar:'تثبيت أو تنزيل',fr:'Installer ou télécharger',de:'Installieren oder herunterladen',es:'Instalar o descargar',ru:'Установить или скачать',hi:'इंस्टॉल या डाउनलोड करें','zh-hans':'安装或下载'};
  const themeLabels = {
    en:['Appearance','System','Light','Dark'], ar:['المظهر','النظام','فاتح','داكن'],
    fr:['Apparence','Système','Clair','Sombre'], es:['Apariencia','Sistema','Claro','Oscuro'],
    de:['Darstellung','System','Hell','Dunkel'], ru:['Оформление','Система','Светлое','Тёмное'],
    hi:['दिखावट','सिस्टम','हल्का','गहरा'], 'zh-hans':['外观','跟随系统','浅色','深色'],
  };
  const keys = ['concern', 'timeline', 'medicines', 'questions'];
  const by = id => document.getElementById(id);
  const picker = by('language'); let active = 'en', loaded = false;
  for (const [k,name] of Object.entries(supported)) {
    const o = document.createElement('option'); o.value = k; o.textContent = name; o.lang = k; picker.append(o);
  }
  function render(lang) {
    active = Object.hasOwn(supported,lang) ? lang : 'en';
    const t = copy[active]; picker.value = active;
    document.documentElement.lang = active; document.documentElement.dir = active === 'ar' ? 'rtl' : 'ltr';
    document.title = t.title + ' · HomzDoctor';
    for (const [id,key] of [['language-label','language'],['title','title'],['warning','fictional'],['example','load'],['summary','summary'],['description','limit'],['disclaimer','disclaimer']]) by(id).textContent=t[key];
    by('home').href = active === 'en' ? '/projects/homzdoctor/' : '/' + active + '/homzdoctor/';
    const installLink = by('install');
    installLink.href = '/install/homzdoctor/?lang=' + encodeURIComponent(active);
    installLink.textContent = installLabels[active];
    const [themeLabel,...themeOptions] = themeLabels[active];
    by('theme-label').textContent = themeLabel;
    for (const [i,option] of [...by('atlas-theme').options].entries()) option.textContent = themeOptions[i];
    const fields = by('fields'); fields.replaceChildren();
    if (loaded) for (const [i,k] of keys.entries()) {
      const d = document.createElement('dt'), v = document.createElement('dd');
      d.textContent=t.fields[i]; v.textContent=t.fixture[k]; fields.append(d,v);
    }
    by('result').hidden = !loaded;
  }
  const example = by('example');
  example.addEventListener('click', () => {
    if (!loaded) {
      loaded = true;
      render(active);
    }
    by('summary').focus();
  });
  picker.addEventListener('change', () => { const u=new URL(location.href);u.searchParams.set('lang',picker.value);history.replaceState(null,'',u);render(picker.value); });
  render((new URLSearchParams(location.search).get('lang') || 'en').toLowerCase());
  by('language-control').hidden = false;
  by('visit-theme').hidden = !document.documentElement.dataset.theme;
  example.hidden = false;
})();
