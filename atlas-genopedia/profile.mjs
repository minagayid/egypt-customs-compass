import {copy,languages} from './locales.mjs';
import {resolveLookup,exportSequence} from './search-export.mjs';
const main=document.querySelector('main'), url=new URL(location.href);
const initial=url.searchParams.get('protein')||'';
main.classList.add('gp-viewer');
/* The route says which language this page is: /es/genopedia/ is the Spanish one.
   The viewer used to start in English on every route and leave the reader to find
   its own selector, so a Spanish URL served an English page. The query parameter
   still wins when it is there. */
const routeLang=(location.pathname.split('/')[1]||'').toLowerCase();
let lang=Object.hasOwn(copy,url.searchParams.get('lang'))?url.searchParams.get('lang')
  :(Object.hasOwn(copy,routeLang)?routeLang:'en');
let query=initial, selected='', coverage=null, result=null, profile=null, phase='idle', generation=0;
let morePhase='idle',scope='reviewed',mapping=null,unreviewedStatus=null;
let yaw=24,pitch=-18;
const NS='http://www.w3.org/2000/svg';
const hosts=new Set(['www.uniprot.org','www.rcsb.org','models.rcsb.org','alphafold.ebi.ac.uk','www.ncbi.nlm.nih.gov','www.ensembl.org','creativecommons.org','www.kaggle.com']);
const staticPath='/api/genopedia';
const palette=['#78f1d0','#f9aac9','#84bfff','#ffd390'];
const acc=/^[A-Z0-9]{6,10}$/;
const ref=/^(?:NM|NP)_\d{6,9}\.\d+$/;
const pdb=/^[0-9][A-Z0-9]{3}$/;
const model=/^AF_AF[A-Z0-9]{6,10}F1$/;
const val=(k,params={})=>copy[lang][k]?.replace(/\{(\w+)\}/g,(_,key)=>params[key]??'')??copy[lang].unavailable;
const num=(n,p=0)=>new Intl.NumberFormat(lang,{minimumFractionDigits:p,maximumFractionDigits:p}).format(n);
function append(parent,children){for(const child of children.flat(Infinity)){if(child!==null&&child!==undefined&&child!==false)parent.append(child instanceof Node?child:document.createTextNode(String(child)));}return parent;}
function el(name,props={},...children){const e=document.createElement(name);for(const [k,v] of Object.entries(props)){if(v!==null&&v!==undefined)e.setAttribute(k,String(v));}return append(e,children);}
function svg(name,attrs={},...children){const e=document.createElementNS(NS,name);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));return append(e,children);}
function anchor(href,label){
  let safe;
  try{safe=new URL(href);}catch{return el('span',{},label);}
  if(safe.protocol!=='https:'||!hosts.has(safe.hostname)||safe.username||safe.password||safe.port)return el('span',{},label);
  return el('a',{href:safe.href,rel:'noreferrer'},label);
}
function code(value){return el('bdi',{},value);}
const up=id=>acc.test(id)?anchor(`https://www.uniprot.org/uniprotkb/${id}/entry`,code(id)):null;
const rcsb=id=>pdb.test(id)?anchor(`https://www.rcsb.org/structure/${id}`,code(`RCSB ${id}`)):null;
const ncbi=(id,db='nuccore')=>ref.test(id)?anchor(`https://www.ncbi.nlm.nih.gov/${db}/${id}`,code(id)):null;
const note=(s,cls='note')=>el('p',{class:cls},s);
function section(title,...children){return el('section',{class:'box'},el('h2',{},title),children);}
function readout(status,extra={}){return note(val(status==='missing'&&extra.stage==='mirror'?'missingMirror':status),'muted');}
function sourceLinks(...links){return el('p',{class:'source links'},links);}
function uniSearch(text){const link=new URL('https://www.uniprot.org/uniprotkb');link.searchParams.set('query',text);return anchor(link.href,val('uniprotSearch'));}
function updateURL(){url.searchParams.set('lang',lang);if(selected)url.searchParams.set('protein',selected);else url.searchParams.delete('protein');history.replaceState(null,'',url);}
const activeInput = () => document.getElementById('q');
function searchFocusGuard() {
  const input = activeInput();
  const value = input?.value;
  return () => Boolean(input && document.activeElement === input && input.value === value);
}
function request(args){return fetch(`${staticPath}?${new URLSearchParams(args)}`,{credentials:'omit',headers:{Accept:'application/json'}}).then(r=>r.json());}
async function search(q,focus=true){
  const turn=++generation;
  query=q;selected='';profile=null;result=null;unreviewedStatus=null;morePhase='idle';
  const lookup=resolveLookup(q);mapping=lookup.mapped?lookup.source:null;
  phase=lookup.source===null?'unmappedArabic':lookup.source?'loading':'invalid';
  updateURL();render(focus?'q':null);
  if(phase!=='loading')return;
  const keepFocus=searchFocusGuard();
  const submittedScope=scope;
  let data;try{data=await request({q:lookup.source,scope:submittedScope});}catch{data={status:'failed'};}
  if(turn!==generation)return;
  if(data.status==='ok'){
    result={...data,query:lookup.source,scope:submittedScope};const candidates=data.candidates??[], upper=lookup.source.toUpperCase();
    const exact=candidates.filter(a=>a.reviewed&&(a.id===upper||a.genes.some(g=>g.toUpperCase()===upper)||a.name.toUpperCase()===upper));
    if(!data.nextCursor&&candidates.length===1&&data.total===1&&candidates[0].reviewed)return select(candidates[0].id,focus&&keepFocus());
    if(!data.nextCursor&&exact.length===1&&data.total===candidates.length)return select(exact[0].id,focus&&keepFocus());
    phase='choose';
  }else{
    unreviewedStatus=data.unreviewedStatus??null;
    phase=data.status==='unavailable'?'failed':data.status;
  }
  render(focus&&keepFocus()?(phase==='choose'?'choices':phase==='outOfScope'&&['hasMatches','unavailable'].includes(unreviewedStatus)?'widen-scope':null):null);
}
async function showMore(){
  if(!result?.nextCursor||morePhase==='loading')return;
  const turn=generation, cursor=result.nextCursor, source=result;
  morePhase='loading';render('more-results');
  const moreButton=document.getElementById('more-results');
  let data;try{data=await request({q:source.query,scope:source.scope,cursor});}catch{data={status:'failed'};}
  if(turn!==generation||result!==source)return;
  if(data.status==='ok'&&Array.isArray(data.candidates)){
    const seen=new Set(result.candidates.map(x=>x.id));
    const fresh=data.candidates.filter(x=>{if(seen.has(x.id))return false;seen.add(x.id);return true;});
    result={...data,query:source.query,scope:source.scope,candidates:[...result.candidates,...fresh],nextCursor:data.nextCursor===cursor?null:data.nextCursor};
    morePhase='idle';render(document.activeElement===moreButton?(fresh.length?'result-'+fresh[0].id:'page-status'):null);
  }else{morePhase=data.status==='limited'?'limited':'failed';render();}
}
async function select(id,focus=true){
  const turn=++generation;phase='loading';profile=null;render(focus?'q':null);
  const keepFocus=searchFocusGuard();
  let data;try{data=await request({id});}catch{data={status:'failed'};}
  if(turn!==generation)return;
  if(data.status==='ok'){selected=data.id;profile=data;phase='profile';updateURL();}
  else phase=data.status==='unavailable'?'failed':data.status;
  render(focus&&profile&&keepFocus()?'protein-title':null);
}
function icon(id,label){return svg('svg',{class:'mol',id,role:'img','aria-label':label,viewBox:'0 0 310 220'},svg('title',{},label),svg('circle',{cx:155,cy:110,r:94,fill:'none',stroke:'#30495f','stroke-dasharray':'2 5'}),svg('g'));}
function plot(id,chains,paint){
  const group=document.querySelector(`#${id} g`);if(!group||!Array.isArray(chains))return;
  const all=chains.flat();if(!all.length||all.length>6000||all.some(p=>!Array.isArray(p)||p.length<4||p.some(n=>!Number.isFinite(n))))return;
  const center=[0,0,0];for(const [,x,y,z] of all){center[0]+=x;center[1]+=y;center[2]+=z;}for(let i=0;i<3;i++)center[i]/=all.length;
  const r=Math.max(1,...all.map(([,x,y,z])=>Math.hypot(x-center[0],y-center[1],z-center[2])));
  const scale=93/r,yr=yaw*Math.PI/180,pr=pitch*Math.PI/180,segments=[];
  for(const [i,chain] of chains.entries()){
    const projected=chain.map(([j,a,b,c,score])=>{
      const x=a-center[0],y=b-center[1],z=c-center[2],xx=x*Math.cos(yr)+z*Math.sin(yr),zz=z*Math.cos(yr)-x*Math.sin(yr);
      return [j,155+xx*scale,110-(y*Math.cos(pr)-zz*Math.sin(pr))*scale,y*Math.sin(pr)+zz*Math.cos(pr),a,b,c,score];
    });
    for(let j=1;j<projected.length;j++){
      const a=projected[j-1],b=projected[j];
      if(b[0]-a[0]!==1||Math.hypot(b[4]-a[4],b[5]-a[5],b[6]-a[6])>4.5)continue;
      segments.push({z:(a[3]+b[3])/2,a,b,color:paint(i,b[7])});
    }
  }
  const fragment=document.createDocumentFragment();
  for(const {a,b,color} of segments.sort((a,b)=>a.z-b.z))fragment.append(svg('line',{x1:a[1].toFixed(2),y1:a[2].toFixed(2),x2:b[1].toFixed(2),y2:b[2].toFixed(2),stroke:color,'stroke-width':2.2}));
  group.replaceChildren(fragment);
}
function confidenceColor(s){return s>=90?'#77b9ff':s>=70?'#65ded0':s>=50?'#ffd673':'#ff9378';}
function draw(){if(!profile)return;plot('pdb',profile.experimental.chains,i=>palette[i%4]);plot('af',[profile.predicted.points].filter(Boolean),(_i,s)=>confidenceColor(s));}
function controls(){
  const sliders=[el('input',{id:'yaw',type:'range',min:-180,max:180,value:yaw,dir:'ltr'}),el('input',{id:'pitch',type:'range',min:-90,max:90,value:pitch,dir:'ltr'})];
  const reDraw=()=>{[yaw,pitch]=sliders.map(s=>+s.value);sliders.forEach(s=>s.setAttribute('aria-valuetext',new Intl.NumberFormat(lang,{style:'unit',unit:'degree',unitDisplay:'long'}).format(+s.value)));draw();};
  for(const slider of sliders)slider.addEventListener('input',reDraw);
  const reset=el('button',{type:'button'},val('reset'));reset.onclick=()=>{sliders[0].value=24;sliders[1].value=-18;reDraw();};
  return el('div',{class:'controls',role:'group','aria-label':val('controls')},el('label',{for:'yaw'},val('yaw'),sliders[0]),el('label',{for:'pitch'},val('pitch'),sliders[1]),reset);
}
const depositedStructureCaution = {
  en: 'Deposited structures can contain mutations, extra chains or missing residues. Check the linked PDB entry before comparing with the canonical sequence.',
  ar: 'قد تتضمن البُنى المودَعة طفرات أو سلاسل إضافية أو بقايا مفقودة. راجع سجل PDB المرتبط قبل المقارنة بالتسلسل المرجعي.',
  fr: 'Les structures déposées peuvent présenter des mutations, des chaînes supplémentaires ou des résidus manquants. Consultez l’entrée PDB avant toute comparaison avec la séquence canonique.',
  es: 'Las estructuras depositadas pueden contener mutaciones, cadenas adicionales o residuos ausentes. Consulta la entrada PDB antes de compararlas con la secuencia canónica.',
  de: 'Hinterlegte Strukturen können Mutationen, zusätzliche Ketten oder fehlende Reste enthalten. Prüfen Sie vor einem Vergleich mit der kanonischen Sequenz den verlinkten PDB-Eintrag.',
  ru: 'Депонированные структуры могут содержать мутации, дополнительные цепи или пропуски остатков. Перед сравнением с канонической последовательностью откройте запись PDB.',
  hi: 'जमा की गई संरचनाओं में उत्परिवर्तन, अतिरिक्त शृंखलाएँ या अनुपस्थित अवशेष हो सकते हैं। मानक अनुक्रम से तुलना से पहले लिंक की गई PDB प्रविष्टि जाँचें।',
  'zh-hans': '已存档的结构可能包含突变、额外的链或缺失的残基。与标准序列比较前，请查看链接的 PDB 条目。'
};
function experimental(x){
  return section(val('experiments'),x.status==='ok'?[el('span',{class:'tag'},x.methods.join(' / '),x.resolution?[' · ',code(`${num(x.resolution,2)} Å`)]:null),icon('pdb',`${val('experiments')} ${x.id}`),note(val('experimentScope')),note(depositedStructureCaution[lang]||depositedStructureCaution.en)]:readout(x.status==='noCrossRef'?'noPdb':x.status,x),x.id?sourceLinks(rcsb(x.id)):null);
}
function predicted(x,id){
  const alpha=acc.test(id)?anchor(`https://alphafold.ebi.ac.uk/entry/${id}`,code('AlphaFold DB')):null;
  const mirror=model.test(x.mirror)?anchor(`https://models.rcsb.org/${x.mirror}.bcif`,code(x.mirror)):null;
  const scale=el('div',{class:'confidence-scale',dir:'ltr'},[90,70,50,0].map((s,i)=>el('span',{class:`tier tier-${i}`},['≥90','70–<90','50–<70','<50'][i])));
  return section(val('prediction'),x.status==='ok'?[el('span',{class:'tag'},val('monomer'),' · ',val('plotted'),' ',code(num(x.mean,2))),icon('af',`${val('prediction')} ${x.entry}`),scale,sourceLinks(alpha,mirror,code(`v${x.revision}`)),sourceLinks(anchor('https://creativecommons.org/licenses/by/4.0/','AlphaFold DB (EMBL-EBI / Google DeepMind): CC BY 4.0'))]:[readout(x.status,x),sourceLinks(alpha,mirror)]);
}
function transcript(r){
  const interval=r.status==='ok'&&[r.start,r.end,r.length].every(Number.isSafeInteger)&&r.start>=1&&r.end>=r.start&&r.length>=r.end;
  const ensembl=/^ENST\d+\.\d+$/.test(r.ensembl)?anchor(`https://www.ensembl.org/Homo_sapiens/Transcript/Summary?t=${r.ensembl.split('.')[0]}`,code(r.ensembl)):null;
  const linkRows=sourceLinks(ncbi(r.id),ncbi(r.refProtein,'protein'),ensembl);
  const map=interval?el('article',{},el('strong',{},code(r.id)),svg('svg',{class:'rna-map',viewBox:'0 0 1000 15',preserveAspectRatio:'none',role:'img','aria-label':val('cds')},svg('rect',{width:1000,height:15,rx:7,fill:'#43586b'}),svg('rect',{x:1000*(r.start-1)/r.length,width:1000*(r.end-r.start+1)/r.length,height:15,fill:'#73efce'})),el('div',{class:'rna-foot'},code('5′'),el('span',{},val('cds'),': ',code(`${num(r.start)}–${num(r.end)}`)),el('span',{},code(num(r.length)),' ',val('nt')),code('3′')),
    note(val(r.nonHuman?'notHuman':ensembl?'mane':'noMane')),r.total>1?note(val('shownTranscript',{n:num(r.total)})):null):null;
  const body=section(val('rnaTitle'),interval?[note(val('rnaScope'),'muted'),map]:[readout(r.status==='noCrossRef'?'noRefseq':r.status==='unavailable'?'transcriptUnavailable':r.status,r),r.nonHuman?note(val('notHuman')):null],linkRows,note(val('rnaNote')));body.classList.add('rna');return body;
}
function sequenceDisclosure(p){
  const details=el('details',{class:'sequence'},el('summary',{},val('sequence')));
  const entry=exportSequence(p);
  if(!entry){append(details,[note(val(p.sequence?'sequenceInvalid':'sequenceOmitted'))]);return details;}
  const pre=el('pre',{dir:'ltr'},entry.sequence),copyAction=el('button',{type:'button'},val('copySequence'));
  const download=el('button',{type:'button'},val('downloadFasta')),status=el('p',{class:'note',role:'status'});
  copyAction.onclick=async()=>{
    try{await navigator.clipboard.writeText(entry.sequence);status.textContent=val('sequenceCopied');}
    catch{
      const range=document.createRange();range.selectNodeContents(pre);
      const selection=window.getSelection();selection?.removeAllRanges();selection?.addRange(range);
      status.textContent=val('manualCopy');
    }
  };
  download.onclick=()=>{
    const blob=URL.createObjectURL(new Blob([entry.fasta],{type:'text/plain;charset=utf-8'}));
    const link=el('a',{href:blob,download:entry.filename,hidden:''});document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(blob),5000);status.textContent=val('downloadStarted');
  };
  return append(details,[pre,el('div',{class:'sequence-actions'},copyAction,download),status]);
}
function choice(p){
  const label=el('strong',{class:'review-label'},val(p.reviewed?'reviewedSource':'unreviewedSource'));
  const meta=el('span',{},code([p.id,...p.genes,p.organism].join(' · ')));
  if(!p.reviewed){
    if(!acc.test(p.id))return null;
    const a=anchor(`https://www.uniprot.org/uniprotkb/${p.id}/entry`,el('span',{},code(p.name),meta,label,' · ',val('sourceOnly')));
    a.className='unreviewed-result';a.id=`result-${p.id}`;return a;
  }
  const button=el('button',{type:'button',id:`result-${p.id}`},code(p.name),meta,label);
  button.onclick=()=>{void select(p.id);};return button;
}
function proteinView(p){
  const heading=el('h2',{id:'protein-title',tabindex:'-1'},code(p.name));
  const seq=sequenceDisclosure(p);
  return el('section',{class:'profile-result','aria-labelledby':'protein-title'},heading,el('div',{class:'meta'},el('span',{},up(p.id)),el('span',{class:'review-label'},val('reviewedSource')),el('span',{},code(p.genes.join(' / '))),el('span',{},val('taxa'),': ',code(p.organism)),el('span',{},val('residues'),': ',code(num(p.length))),el('span',{},val('mass'),': ',code(`${num(p.mass)} Da`))),seq,
    p.experimental.status==='ok'||p.predicted.status==='ok'?controls():null,
    el('div',{class:'duo'},experimental(p.experimental),predicted(p.predicted,p.id)),
    p.experimental.status==='ok'&&p.predicted.status==='ok'?note(val('independent')):null,transcript(p.rna));
}
function research(){
  const metric=(key,x)=>el('div',{},el('dt',{},val(key)),el('dd',{},code(num(x,4))));
  const body=section(val('research'),note(val('researchInfo'),'muted'),el('p',{},val('tested')),el('dl',{},metric('classifier',0.8491),metric('baseline',0.8057)),note(val('limit')),sourceLinks(anchor('https://www.kaggle.com/code/minagayid/genopedia-coding-status-cnn-refseq-grch38','Kaggle')));
  body.classList.add('research');return body;
}
function render(focus){
  const prior=activeInput();
  const active=document.activeElement;
  const retainedId=main.contains(active)?active.id:null;
  const selection=prior&&active===prior?[prior.selectionStart,prior.selectionEnd,prior.selectionDirection]:null;
  document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';
  document.title=`${profile?.name??val('title')} · GenoPedia`;
  const language=el('select',{id:'lang'},Object.entries(languages).map(([key,label])=>el('option',{value:key,lang:key,selected:key===lang?'':null},label)));
  language.onchange=()=>{query=document.querySelector('#q').value;lang=language.value;updateURL();render('lang');};
  const input=el('input',{id:'q',type:'search',name:'q',maxlength:'100',placeholder:val(lang==='ar'?'arabicExample':'example'),value:prior?.value??query,required:'',autocomplete:'off',dir:'auto'});
  const include=el('input',{id:'include-unreviewed',type:'checkbox',checked:scope==='all'?'':null});
  include.onchange=()=>{
    scope=include.checked?'all':'reviewed';
    if(input.value.trim()||phase!=='idle')void search(input.value,false);
  };
  const form=el('form',{class:'search'},el('label',{for:'q'},val('searchLabel')),
    el('div',{class:'search-row'},input,el('button',{type:'submit'},val('submit'))),
    el('label',{for:'include-unreviewed',class:'scope-switch'},include,val('includeUnreviewed')),
    note(val('scopeHelp')),
    lang==='ar'?note(val('arabicHint')):null);
  form.onsubmit=e=>{e.preventDefault();void search(input.value);};
  const status=el('div',{class:'lookup-status',role:'status'});
  if(phase==='loading')append(status,[note(val('loading'),'muted')]);
  else if(phase==='outOfScope'){
    const text=scope==='all'?'outsideAll':unreviewedStatus==='hasMatches'?'widerFound':unreviewedStatus==='unavailable'?'widerUnknown':'outside';
    const widen=scope==='reviewed'&&['hasMatches','unavailable'].includes(unreviewedStatus)?el('button',{id:'widen-scope',type:'button'},val('widenScope')):null;
    if(widen)widen.onclick=()=>{scope='all';void search(query);};
    append(status,[note(val(text),'muted'),widen,query?uniSearch(mapping??query):null]);
  }else if(!['idle','choose','profile'].includes(phase))append(status,[note(val(phase),'muted')]);
  const choose=phase==='choose'&&result?el('section',{class:'choices','aria-labelledby':'choices'},el('h2',{id:'choices',tabindex:'-1'},val('choose')),
    el('p',{id:'page-status',tabindex:'-1',role:'status',class:'note'},Number.isSafeInteger(result.total)?val('resultCount',{n:num(result.candidates.length),total:num(result.total)}):val('resultCountUnknown',{n:num(result.candidates.length)})),
    result.candidates.map(choice),
    ['failed','limited'].includes(morePhase)?el('p',{role:'status',class:'note'},val(morePhase==='limited'?'limited':'moreFailed')):null,
    result.nextCursor?el('button',{id:'more-results',type:'button','aria-disabled':morePhase==='loading'?'true':null},val(morePhase==='loading'?'loading':morePhase==='idle'?'showMore':'retry')):result.total>result.candidates.length?[note(val('moreEnd')),uniSearch(result.query)]:null):null;
  if(choose?.querySelector('#more-results'))choose.querySelector('#more-results').onclick=()=>{void showMore();};
  const content=document.createDocumentFragment();
  append(content,[el('div',{class:'gp-top'},el('span',{class:'brand'},'GenoPedia'),' ',el('label',{for:'lang',class:'label gp-language'},el('span',{},val('language')),language)),
    el('header',{class:'gp-hero'},el('p',{class:'kicker'},val('eyebrow')),el('h1',{},val('title')),el('p',{class:'intro muted'},val('intro')),el('p',{id:'coverage',class:'coverage'},coverage===null?'':coverage===false?val('coverageFail'):val('coverage',{n:num(coverage)}))),
    form,mapping?el('p',{class:'note',id:'mapped-query'},val('mappedQuery'),' ',code(mapping)):null,status,choose,profile?proteinView(profile):null,research()]);
  main.replaceChildren(content);
  draw();
  // Search responses rerender the complete panel. Preserve the current draft
  // and the user's active control unless the action explicitly moves focus.
  const target=(focus&&document.getElementById(focus))||(retainedId&&document.getElementById(retainedId));
  if(target){
    target.focus();
    if(target===input&&selection&&selection[0]!==null)input.setSelectionRange(...selection);
  }
}
render();
request({coverage:1}).then(c=>{coverage=c.status==='ok'&&Number.isSafeInteger(c.human)?c.human:false;}).catch(()=>{coverage=false;}).finally(()=>{document.querySelector('#coverage').textContent=coverage===false?val('coverageFail'):val('coverage',{n:num(coverage)});});
if(initial)void search(initial,false);
