'use strict';
// A module, so the fallback below is the same rules the case page runs rather than a copy.
import { fixedScreenText } from './fixed-screen.mjs';
const select=document.getElementById('fixture'), button=document.getElementById('run'), status=document.getElementById('status'), result=document.getElementById('result'), input=document.getElementById('input'), resultTitle=document.getElementById('result-title');
// The heading is two elements: the English on its own line and the Arabic on its own line under
// it, right to left. One string carrying both wraps inside a left-to-right heading and drops the
// end of the Arabic phrase onto the next line, where an Arabic reader meets the tail first.
const TITLE_MODEL={en:'2 · Model output (research only)',ar:'مخرجات النموذج (بحث فقط)'}, TITLE_FIXED={"en":"2 · Fixed fictional example — no model response","ar":"إجابة الفحص الثابت للمثال الوهمي، من غير موديل","es":"Ejemplo ficticio: comprobación fija, sin respuesta del modelo","de":"Fiktives Beispiel: feste Prüfung, keine Modellantwort","fr":"Exemple fictif : vérification fixe, sans réponse du modèle","ru":"Вымышленный пример: фиксированная проверка, без ответа модели","hi":"काल्पनिक उदाहरण: तय जाँच, मॉडल का उत्तर नहीं","zh-hans":"虚构示例：固定筛查，无模型回答"};
// Every status line this page shows, in the language of the page. The tool pages read their
// strings from the per-language dictionaries; this page is its own small module, so the table
// lives here. A language with no entry falls back to English rather than showing nothing.
const STATUS={
 en:{ready:'Ready: fixed server-owned examples only.',
     requesting:'Requesting a fresh model reading…',
     live:'Live response for a fictional case; independent verification required.',
     fixed:'The clinical check did not run this time. The fixed screen answered instead, and the answer says so.',
     unavailable:'The research endpoint is unavailable.'},
 ar:{ready:'جاهز: أمثلة ثابتة مملوكة للسيرفر بس، مش بياناتك.',
     requesting:'بنطلب قراءة جديدة من الموديل…',
     live:'رد مباشر لحالة وهمية؛ لازم مراجعة مستقلة.',
     fixed:'الفحص السريري مجراش المرة دي. الفحص الثابت هو اللي رد، والرد بيقول كده.',
     unavailable:'مسار البحث مش متاح دلوقتي.'},
 es:{ready:'Listo: solo ejemplos fijos propiedad del servidor.',
     requesting:'Solicitando una nueva lectura del modelo…',
     live:'Respuesta en vivo para un caso ficticio; se requiere verificación independiente.',
     fixed:'La comprobación clínica no se ejecutó esta vez. Respondió la pantalla fija, y la respuesta lo dice.',
     unavailable:'La ruta de investigación no está disponible.'},
 de:{ready:'Bereit: nur feste, servereigene Beispiele.',
     requesting:'Eine neue Modelllesung wird angefordert…',
     live:'Live-Antwort für einen fiktiven Fall; unabhängige Prüfung erforderlich.',
     fixed:'Die klinische Prüfung lief diesmal nicht. Stattdessen antwortete der feste Screen, und die Antwort sagt das.',
     unavailable:'Der Recherche-Endpunkt ist nicht verfügbar.'},
 fr:{ready:'Prêt : uniquement des exemples fixes fournis par le serveur.',
     requesting:'Demande d’une nouvelle lecture du modèle…',
     live:'Réponse en direct pour un cas fictif ; vérification indépendante requise.',
     fixed:'Le contrôle clinique n’a pas tourné cette fois. C’est l’écran fixe qui a répondu, et la réponse le dit.',
     unavailable:'La route de recherche n’est pas disponible.'},
 ru:{ready:'Готово: только фиксированные примеры с сервера.',
     requesting:'Запрашиваем новое чтение модели…',
     live:'Живой ответ для вымышленного случая; нужна независимая проверка.',
     fixed:'Клиническая проверка на этот раз не запускалась. Ответил фиксированный экран, и ответ это говорит.',
     unavailable:'Маршрут исследования недоступен.'},
 hi:{ready:'तैयार: सिर्फ़ सर्वर के तय उदाहरण।',
     requesting:'मॉडल से नई रीडिंग माँगी जा रही है…',
     live:'काल्पनिक केस के लिए सीधा जवाब; स्वतंत्र जाँच ज़रूरी है।',
     fixed:'इस बार क्लिनिकल जाँच नहीं चली। तय स्क्रीन ने जवाब दिया, और जवाब यह बताता है।',
     unavailable:'रिसर्च एंडपॉइंट उपलब्ध नहीं है।'},
 'zh-hans':{ready:'就绪：仅限服务器自有的固定示例。',
     requesting:'正在请求模型重新读取…',
     live:'虚构病例的实时回答；需要独立核验。',
     fixed:'本次未运行临床检查。由固定筛查作答，回答中已说明。',
     unavailable:'研究接口当前不可用。'},
};
const LANG=(document.documentElement.lang||'en').toLowerCase();
function S(key){const t=STATUS[LANG]||STATUS.en;return t[key]||STATUS.en[key];}
const titleEn=document.getElementById('result-title-en'), titleAr=document.getElementById('result-title-ar');
const localModelTitle=titleEn ? titleEn.textContent : '';
function setTitle(title){
  if(!titleEn||!titleAr) return;
  const pageLang=(document.documentElement.lang||'en').toLowerCase();
  // The fixed result is not a model response. Keep its heading explicit in every
  // locale, and restore the original localized research heading on a new selection.
  if(pageLang==='en'){titleEn.textContent=title.en;titleAr.textContent=title.ar;return;}
  if(pageLang==='ar'){titleEn.textContent='';titleAr.textContent=title.ar||title.en;return;}
  titleEn.textContent=title===TITLE_FIXED ? (TITLE_FIXED[pageLang]||TITLE_FIXED.en) : localModelTitle;
  titleAr.textContent='';
}

// The result box holds a pre for a model reading and two pre blocks, one per direction, for the
// fixed-screen answer: Arabic punctuation sits at the wrong end of a line when it is run through a
// left-to-right paragraph.
function showBlocks(blocks){result.replaceChildren(...blocks.map(b=>{const pre=document.createElement('pre');pre.textContent=b.text;pre.lang=b.lang||'';if(b.lang){pre.dir=b.lang==='ar'?'rtl':'ltr';}return pre;}));}
let fixtures=[];
// One generation counter for the page. A request carries the generation it started in, the fixture
// it was started for and the language it asked in, and a result is painted only while its generation
// is still current. Without that, a slow answer for the fixture that was selected when Run was
// pressed can land after the reader has selected another one, and the screen then shows one
// fixture's answer under another fixture's name, labelled as a live model response. On a page whose
// claim is "this is what the model returned for this input", that is the worst thing it can do.
let gen=0;
function clearAnswer(){
  result.replaceChildren();
  delete result.dataset.reason;
  setTitle(TITLE_MODEL);
  status.textContent='';
}
// The server's fixed fixtures have reviewed language identities. JSON keys are
// English, while two fixtures contain an Arabic story. Future unknown fixtures
// must not inherit the viewer's language or be guessed from arbitrary text.
const FIXTURE_LANGUAGE = {
  cough:['en','FICTIONAL: mild dry cough for three days, no breathing difficulty'],
  throat:['en','FICTIONAL: sore throat and fever for two days'],
  'throat-en':['en','FICTIONAL: my throat hurts and I have had a fever for two days'],
  'vague-en':['en',"FICTIONAL: I don't feel well"],
  'throat-ar':['ar','حالة خيالية: زوري بيوجعني وسخونية بقالي يومين'],
  'vague-ar':['ar','حالة خيالية: مش حاسس بنفسي كويس']
};
function showFixture(f) {
  const text=JSON.stringify(f??{},null,2);
  const reviewed=f && Object.hasOwn(FIXTURE_LANGUAGE,f.id) ? FIXTURE_LANGUAGE[f.id] : null;
  const known=reviewed && f.intake?.story===reviewed[1] ? reviewed[0] : '';
  input.lang=known?'en':'';
  input.textContent=text;
  if(known==='ar' && typeof f.intake?.story==='string'){
    const quoted=JSON.stringify(f.intake.story), at=text.indexOf(quoted);
    if(at<0){input.lang='';return;}
    const story=document.createElement('span');story.lang='ar';story.dir='rtl';story.textContent=quoted;
    input.replaceChildren(document.createTextNode(text.slice(0,at)),story,document.createTextNode(text.slice(at+quoted.length)));
  }
}
function show(){const f=fixtures.find(x=>x.id===select.value);showFixture(f);
  // The selection changed: any answer on screen belongs to a fixture that is no longer selected, and
  // any request still in the air is now a request for the wrong fixture.
  gen++;clearAnswer();if(fixtures.length)button.disabled=false;}
select.addEventListener('change',show);
async function boot(){try{const response=await fetch('/api/homz/demo-assess',{cache:'no-store'});const data=await response.json();if(!response.ok||data.mode!=='fictional_only'||!Array.isArray(data.fixtures))throw Error();fixtures=data.fixtures;for(const f of fixtures){const o=document.createElement('option');o.value=f.id;o.textContent=f.id;select.append(o);}show();button.disabled=!fixtures.length;status.textContent=S('ready');}catch{status.textContent=S('unavailable');}}
button.addEventListener('click',async()=>{
  // Captured at the click, not read again when the answer lands.
  const myGen=++gen, fixtureId=select.value, fixture=fixtures.find(x=>x.id===fixtureId);
  const lang=document.documentElement.lang==='ar'?'ar':'en';
  button.disabled=true;clearAnswer();status.textContent=S('requesting');
  try{
    const r=await fetch('/api/homz/demo-assess',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({fixtureId,lang})});
    const d=await r.json();
    // Superseded: another fixture was selected, or another Run was pressed. Paint nothing.
    if(myGen!==gen) return;
    if(!r.ok||!d.assessment||d.clinical_release!==false) throw Error(d.error||'unavailable');
    const a=d.assessment;setTitle(TITLE_MODEL);showBlocks([{text:JSON.stringify({provider:a.provider,model:a.model,summary:a.summary,differential:a.differential,tests:a.tests,clinical_release:false,image_inference:false,prescription:null},null,2)}]);status.textContent=S('live');
  }catch(e){
    if(myGen!==gen) return;
    // The model route is unavailable — the daily cap, a timeout, a provider error. The page still
    // answers: the fixed warning-pattern screen runs on the fixture this request was made for, not
    // on whatever is selected now, and the answer says in both languages that the clinical check did
    // not run. A reader is never left with an error string where an answer goes, and a labelled
    // weaker answer never reads as the model's.
    const reason=String((e&&e.message)||'unavailable');
    const fixed=fixedScreenText(fixture,reason);
    setTitle(TITLE_FIXED);
    // The code stays out of the page: it is our word for what happened, not the reader's.
    result.dataset.reason=fixed.code;
    showBlocks([{text:fixed.en,lang:'en'},{text:fixed.ar,lang:'ar'}]);
    status.textContent=S('fixed');
  }finally{
    // Only the current generation owns the button. A superseded request must not re-enable it while
    // a newer one is still running, and a selection change re-enables it on its own.
    if(myGen===gen) button.disabled=false;
  }});
boot();
