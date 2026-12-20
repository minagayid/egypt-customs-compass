(() => {
  'use strict';
  const host = document.getElementById('denta-anatomy');
  if (!host) return;
  const ln = (document.documentElement.lang || 'en').toLowerCase();
  const words = {
    en: ['Explore dental anatomy in 3D','Single molar','Full upper arch','Rotate with a drag or arrow keys. Use + / − to zoom.','Zoom in','Zoom out','Reset view','Loading the sample…','Sample ready.','The 3D sample could not be displayed.','Educational models, not patient scans or outputs from your own case.','Fourteen upper teeth, excluding wisdom teeth.','Source and CC BY-SA 2.1 JP license','Rotate left','Rotate right','Rotate up','Rotate down','Interactive dental anatomy model'],
    ar: ['استكشف تشريح الأسنان ثلاثي الأبعاد','ضرس واحد','القوس العلوي الكامل','لفّ النموذج بالسحب أو الأسهم، واستخدم + / − للتكبير والتصغير.','تكبير','تصغير','إعادة ضبط','جاري تحميل العينة…','العينة جاهزة.','تعذّر عرض العينة ثلاثية الأبعاد.','نماذج تعليمية، مش أشعة مرضى ولا نتائج حالتك.','١٤ سنّ في الفك العلوي، من غير ضروس العقل.','المصدر وترخيص CC BY-SA 2.1 JP','تدوير لليسار','تدوير لليمين','تدوير لأعلى','تدوير لأسفل','نموذج تفاعلي لتشريح الأسنان'],
    de: ['Zahnanatomie in 3D','Einzelner Backenzahn','Oberer Zahnbogen','Ziehen oder Pfeiltasten zum Drehen. + / − zum Zoomen.','Vergrößern','Verkleinern','Ansicht zurücksetzen','Modell wird geladen…','Modell bereit.','Das 3D-Modell kann nicht angezeigt werden.','Lehrmodelle, keine Patientenscans oder Ergebnisse Ihres Falls.','Vierzehn obere Zähne ohne Weisheitszähne.','Quelle und CC BY-SA 2.1 JP-Lizenz','Nach links drehen','Nach rechts drehen','Nach oben drehen','Nach unten drehen','Interaktives Modell der Zahnanatomie'],
    es: ['Explora la anatomía dental en 3D','Un molar','Arcada superior completa','Arrastra o usa las flechas para girar. Usa + / − para cambiar el zoom.','Acercar','Alejar','Restablecer vista','Cargando la muestra…','Muestra lista.','No se pudo mostrar la muestra 3D.','Modelos educativos, no escaneos de pacientes ni resultados de tu caso.','Catorce dientes superiores, sin las muelas del juicio.','Fuente y licencia CC BY-SA 2.1 JP','Girar a la izquierda','Girar a la derecha','Girar hacia arriba','Girar hacia abajo','Modelo interactivo de anatomía dental'],
    fr: ['Explorez l’anatomie dentaire en 3D','Une molaire','Arcade supérieure complète','Faites glisser ou utilisez les flèches pour pivoter. Utilisez + / − pour zoomer.','Agrandir','Réduire','Réinitialiser la vue','Chargement du modèle…','Modèle prêt.','Impossible d’afficher le modèle 3D.','Modèles éducatifs, ni scans de patients ni résultats de votre cas.','Quatorze dents supérieures, sans les dents de sagesse.','Source et licence CC BY-SA 2.1 JP','Tourner à gauche','Tourner à droite','Tourner vers le haut','Tourner vers le bas','Modèle interactif d’anatomie dentaire'],
    ru: ['Анатомия зубов в 3D','Один моляр','Верхняя зубная дуга','Перетаскивайте модель или используйте стрелки. Масштаб: + / −.','Приблизить','Отдалить','Сбросить вид','Загрузка модели…','Модель готова.','Не удалось показать 3D-модель.','Учебные модели, не сканы пациентов и не результаты вашего случая.','14 верхних зубов без зубов мудрости.','Источник и лицензия CC BY-SA 2.1 JP','Повернуть влево','Повернуть вправо','Повернуть вверх','Повернуть вниз','Интерактивная модель анатомии зубов'],
    hi: ['3D में दाँतों की संरचना देखें','एक दाढ़','ऊपरी दंत चाप','खींचकर या तीर कुंजियों से घुमाएँ। ज़ूम के लिए + / − इस्तेमाल करें।','ज़ूम इन','ज़ूम आउट','दृश्य रीसेट करें','मॉडल लोड हो रहा है…','मॉडल तैयार है।','3D मॉडल नहीं दिखाया जा सका।','शैक्षिक मॉडल: मरीज़ के स्कैन या आपके केस के परिणाम नहीं।','अक्ल दाढ़ को छोड़कर चौदह ऊपरी दाँत।','स्रोत और CC BY-SA 2.1 JP लाइसेंस','बाएँ घुमाएँ','दाएँ घुमाएँ','ऊपर घुमाएँ','नीचे घुमाएँ','दंत संरचना का इंटरैक्टिव मॉडल'],
    'zh-hans': ['探索 3D 牙齿解剖','单颗磨牙','完整上颌牙弓','拖动或使用方向键旋转，使用 + / − 缩放。','放大','缩小','重置视图','正在加载模型…','模型已就绪。','无法显示 3D 模型。','教学模型，并非患者扫描或您的病例结果。','上颌 14 颗牙齿，不含智齿。','来源和 CC BY-SA 2.1 JP 许可','向左旋转','向右旋转','向上旋转','向下旋转','交互式牙齿解剖模型'],
  }[ln] || null;
  if (!words) return;
  const [title, molar, arch, instructions, zin, zout, reset, wait, ready, error, limitation, archDesc, source, left, right, up, down, canvasLabel] = words;
  const adaptations={en:'Meshes separated or assembled and oriented for this viewer.',ar:'اتجمّعت أو اتفصلت المجسّمات واتعدّل اتجاهها للعرض.',de:'Netze für die Anzeige getrennt oder zusammengesetzt und ausgerichtet.',es:'Mallas separadas o ensambladas y orientadas para este visor.',fr:'Maillages séparés ou assemblés et orientés pour cette visionneuse.',ru:'Сетки разделены или собраны и ориентированы для просмотра.',hi:'मेश को दर्शक के लिए अलग या संयोजित कर उचित दिशा में रखा गया है।','zh-hans':'网格经拆分或组装并调整方向以便显示。'};
  const scaleNote = {"en": "Each sample is sized to fit the viewer, not shown to scale.", "ar": "كل عينة بتتظبط على مساحة العرض، مش بمقياس الحجم الحقيقي.", "de": "Jedes Modell wird an die Ansicht angepasst und nicht maßstabsgetreu dargestellt.", "es": "Cada modelo se ajusta al visor; no se muestra a escala.", "fr": "Chaque modèle est ajusté à la vue et n’est pas affiché à l’échelle.", "ru": "Размер каждой модели подогнан под окно просмотра, масштаб не соблюдён.", "hi": "हर नमूने का आकार व्यूअर के अनुसार बदला गया है; यह वास्तविक माप में नहीं है।", "zh-hans": "每个模型都单独缩放以适应视窗，并非按实际比例显示。"};
  const buildTag = document.currentScript ? new URL(document.currentScript.src, location.href).search : '';
  const paths = {molar:'/assets/anatomy/molar.obj', arch:'/assets/anatomy/upper-arch.obj'};
  const MAX_BYTES = 8_000_000, MAX_FACES = 120_000;
  const add = (tag, parent, label) => {
    const n = document.createElement(tag);
    if (label !== undefined) n.textContent = label;
    parent.append(n);
    return n;
  };
  const heading = add('h2',host,title); heading.id = 'denta-anatomy-heading';
  host.setAttribute('aria-labelledby',heading.id);
  const note = add('p',host,limitation+' '+scaleNote[ln]); note.className = 'denta-anatomy-note';
  const choice = add('div',host); choice.className = 'denta-anatomy-choice';
  const modelBtns = {};
  function button(parent,label,visual,fn) {
    const b = add('button',parent,visual ?? label); b.type='button';
    if (visual) {b.setAttribute('aria-label',label); b.title=label;}
    b.addEventListener('click',fn); return b;
  }
  modelBtns.molar = button(choice,molar,null,()=>load('molar'));
  modelBtns.arch = button(choice,arch,null,()=>load('arch'));
  const canvas = add('canvas',host,canvasLabel); canvas.tabIndex=0;
  canvas.setAttribute('aria-label',canvasLabel);
  canvas.setAttribute('aria-describedby','denta-anatomy-guide');
  canvas.dataset.dentaState='loading';
  const still=add('img',host); still.className='denta-anatomy-still'; still.hidden=true; still.alt=''; still.decoding='async';
  const controls=add('div',host); controls.className='denta-anatomy-controls';
  const guide=add('p',host,instructions); guide.id='denta-anatomy-guide';
  const status=add('p',host,wait); status.className='denta-anatomy-status'; status.setAttribute('role','status');
  const caption=add('p',host); caption.className='denta-anatomy-caption'; caption.hidden=true;
  const credit=add('a',host,source);
  credit.href='/assets/anatomy/README.txt';
  credit.title='BodyParts3D, Database Center for Life Science (DBCLS), CC BY-SA 2.1 JP';
  add('span',host,' · BodyParts3D / DBCLS');
  const license=add('a',host,'CC BY-SA 2.1 JP');
  license.href='https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en';
  license.className='denta-anatomy-license';
  add('p',host,adaptations[ln]);
  const viewButtons = [
    button(controls,left,'←',()=>rotate(-.20,0)), button(controls,right,'→',()=>rotate(.20,0)),
    button(controls,up,'↑',()=>rotate(0,-.20)), button(controls,down,'↓',()=>rotate(0,.20)),
    button(controls,zin,'+',()=>scale(1.18)), button(controls,zout,'−',()=>scale(1/1.18)),
    button(controls,reset,null,()=>resetView())
  ];
  function parseOBJ(input) {
    const points=[], triangles=[];
    const lo=[Infinity,Infinity,Infinity], hi=[-Infinity,-Infinity,-Infinity];
    for (const line of input.split(/\r?\n/)) {
      const p=line.trim().split(/\s+/);
      if (p[0]==='v') {
        if (p.length<4 || points.length>=MAX_FACES*3) throw Error('vertex-count');
        const v=p.slice(1,4).map(Number);
        if (!v.every(Number.isFinite)) throw Error('vertex');
        v.forEach((q,i)=>{lo[i]=Math.min(lo[i],q);hi[i]=Math.max(hi[i],q);});
        points.push(v);
      } else if (p[0]==='f') {
        if (p.length<4||p.length>13) throw Error('face');
        const face=p.slice(1).map(x=>{
          const n=Number(x.split('/')[0]), i=n<0?points.length+n:n-1;
          if (!Number.isSafeInteger(n)||n===0||i<0||i>=points.length) throw Error('index');
          return i;
        });
        for(let k=1;k<face.length-1;k++) {
          if(triangles.length>=MAX_FACES) throw Error('triangle-count');
          triangles.push([face[0],face[k],face[k+1]]);
        }
      }
    }
    const center=lo.map((q,i)=>(hi[i]+q)/2);
    const radius=Math.hypot(...lo.map((q,i)=>hi[i]-q))/2;
    if (!(radius>0) || !Number.isFinite(radius) || !triangles.length) throw Error('bounds');
    const xyz=points.map(v=>v.map((q,i)=>(q-center[i])/radius));
    const normals=points.map(()=>[0,0,0]);
    for(const [a,b,c] of triangles){
      const v=xyz[a],u=xyz[b].map((q,i)=>q-v[i]),w=xyz[c].map((q,i)=>q-v[i]);
      const n=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
      for(const j of [a,b,c]) for(let i=0;i<3;i++) normals[j][i]+=n[i];
    }
    normals.forEach((n,j)=>{const d=Math.hypot(...n); normals[j]=d>0?n.map(q=>q/d):[0,0,1];});
    const mesh=new Float32Array(triangles.length*18);
    let p=0;
    for(const t of triangles) for(const j of t) {mesh.set(xyz[j],p);mesh.set(normals[j],p+3);p+=6;}
    return mesh;
  }
  const gl=canvas.getContext('webgl',{alpha:false,antialias:true,depth:true});
  const state={key:'molar',yaw:.55,pitch:-.3,zoom:1,seq:0,count:0,frame:0,drag:null,abort:null};
  let gpu;
  function initGpu() {
    if(!gl) return;
    try {
      const vertex=shader(gl.VERTEX_SHADER,`
        attribute vec3 a; attribute vec3 b;
        uniform vec2 yaw; uniform vec2 pit; uniform vec2 fit; varying vec3 n;
        vec3 rot(vec3 p) {
          vec3 q=vec3(yaw.x*p.x+yaw.y*p.z,p.y,-yaw.y*p.x+yaw.x*p.z);
          return vec3(q.x,pit.x*q.y-pit.y*q.z,pit.y*q.y+pit.x*q.z);
        }
        void main() {vec3 p=rot(a);n=rot(b);gl_Position=vec4(p.xy*fit,-p.z*.55,1.);}
      `);
      const fragment=shader(gl.FRAGMENT_SHADER,`
        precision mediump float; varying vec3 n;
        void main(){vec3 q=normalize(n);float h=abs(dot(q,normalize(vec3(-.55,.70,1.))));
        float rim=pow(1.-abs(q.z),4.);vec3 tone=mix(vec3(.34,.42,.49),vec3(1.,.96,.87),.17+.83*h);
        gl_FragColor=vec4(tone+rim*vec3(.10,.13,.15),1.);}
      `);
      const program=gl.createProgram();
      gl.attachShader(program,vertex);gl.attachShader(program,fragment);gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error('link');
      gl.deleteShader(vertex);gl.deleteShader(fragment);gl.useProgram(program);
      const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      [[gl.getAttribLocation(program,'a'),0],[gl.getAttribLocation(program,'b'),12]].forEach(([i,offset])=>{
        gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,offset);
      });
      gl.enable(gl.DEPTH_TEST);
      gpu={yaw:gl.getUniformLocation(program,'yaw'),pitch:gl.getUniformLocation(program,'pit'),fit:gl.getUniformLocation(program,'fit')};
    } catch {gpu=null;}
  }
  initGpu();
  function shader(kind,src){const s=gl.createShader(kind);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error('shader');return s;}
  function draw() {
    state.frame=0;
    if(!gpu) return;
    const rect=canvas.getBoundingClientRect(), dpr=Math.min(devicePixelRatio||1,2);
    if (!rect.width||!rect.height) return;
    const width=Math.round(rect.width*dpr),height=Math.round(rect.height*dpr);
    if(canvas.width!==width)canvas.width=width;
    if(canvas.height!==height)canvas.height=height;
    gl.viewport(0,0,width,height);gl.clearColor(.055,.098,.145,1);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const base=.84*state.zoom, min=Math.min(width,height);
    gl.uniform2f(gpu.fit,base*min/width,base*min/height);
    gl.uniform2f(gpu.yaw,Math.cos(state.yaw),Math.sin(state.yaw));
    gl.uniform2f(gpu.pitch,Math.cos(state.pitch),Math.sin(state.pitch));
    gl.drawArrays(gl.TRIANGLES,0,state.count);
  }
  function schedule(){if(!state.frame)state.frame=requestAnimationFrame(draw);}
  function rotate(x,y){state.yaw+=x;state.pitch+=y;schedule();}
  function scale(f){state.zoom=Math.min(3.5,Math.max(.55,state.zoom*f));schedule();}
  function resetView(){state.yaw=state.key==='arch'?.30:.55;state.pitch=state.key==='arch'?-1.05:-.30;state.zoom=state.key==='arch'?1.3:1;schedule();}
  function setState(value,label){
    canvas.dataset.dentaState=value; status.textContent=label;
    viewButtons.forEach(b=>{b.disabled=value!=='ready';});
    const fallback=value==='error';
    canvas.hidden=fallback; still.hidden=!fallback;
    if(fallback){
      const url=paths[state.key].replace(/\.obj$/,'.webp')+buildTag;
      still.src=url;
      still.alt=modelBtns[state.key].textContent;
    }
  }
  async function load(key) {
    state.key=key;const seq=++state.seq;
    state.abort?.abort();state.abort=null;
    Object.entries(modelBtns).forEach(([name,b])=>b.setAttribute('aria-pressed',String(name===key)));
    caption.textContent=archDesc;caption.hidden=key!=='arch';
    resetView();
    if(!gpu){setState('error',error);return;}
    state.count=0;schedule();setState('loading',wait);
    const controller=new AbortController();state.abort=controller;
    try {
      const r=await fetch(paths[key]+buildTag,{credentials:'omit',cache:'default',signal:controller.signal});
      if(!r.ok||Number(r.headers.get('content-length'))>MAX_BYTES)throw Error('sample');
      const raw=await r.text();
      if(raw.length>MAX_BYTES)throw Error('size');
      if(seq!==state.seq)return;
      const mesh=parseOBJ(raw);
      gl.bufferData(gl.ARRAY_BUFFER,mesh,gl.STATIC_DRAW);
      state.count=mesh.length/6;setState('ready',ready);schedule();
    } catch {if(seq===state.seq)setState('error',error);}
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0||canvas.dataset.dentaState!=='ready')return;
    state.drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    if(state.drag?.id!==e.pointerId)return;
    rotate((e.clientX-state.drag.x)*.008,(e.clientY-state.drag.y)*.008);
    state.drag.x=e.clientX;state.drag.y=e.clientY;
  });
  for(const key of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(key,e=>{if(state.drag?.id===e.pointerId)state.drag=null;});
  canvas.addEventListener('wheel',e=>{if(document.activeElement===canvas&&canvas.dataset.dentaState==='ready'){e.preventDefault();scale(e.deltaY<0?1.10:1/1.10);}}, {passive:false});
  canvas.addEventListener('keydown',e=>{
    if(canvas.dataset.dentaState!=='ready'||e.ctrlKey||e.altKey||e.metaKey)return;
    const ops={ArrowLeft:()=>rotate(-.20,0),ArrowRight:()=>rotate(.20,0),ArrowUp:()=>rotate(0,-.20),ArrowDown:()=>rotate(0,.20),'+':()=>scale(1.18),'=':()=>scale(1.18),'-':()=>scale(1/1.18),Home:resetView,'0':resetView};
    if(!Object.hasOwn(ops,e.key))return;
    e.preventDefault();ops[e.key]();
  });
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();gpu=null;state.seq++;state.abort?.abort();setState('error',error);});
  canvas.addEventListener('webglcontextrestored',()=>{initGpu();if(gpu)load(state.key);});
  if(typeof ResizeObserver==='function')new ResizeObserver(schedule).observe(canvas);
  else window.addEventListener('resize',schedule);
  const history = host.closest('details');
  if(!history || history.open)load('molar');
  else history.addEventListener('toggle',function firstOpen(){
    if(!history.open)return;
    history.removeEventListener('toggle',firstOpen);
    load('molar');
  });
})();
