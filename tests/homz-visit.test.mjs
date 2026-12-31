import test from 'node:test';
import assert from 'node:assert/strict';
import {compareReport,imageHeader,viewport,egyptOTC,previewMetrics,isVisitNote} from '../atlas-homz/homzdoctor/visit/visit.mjs';

test('Use report units without converting only the result', () => {
  for(const [name,u,v,l,h,f] of [
    ['Hb','g/L','140','120','160',0],['Hb','g/dL','14','12','16',0],
    ['Glucose','mmol/L','٥٫٠','٣٫٩','٥٫٥',0],['Glucose','mg/dL','101','60','100',1],
    ['Hb','g/L','119.99','120','160',-1],['Hb','g/L','120','120','160',0],
    ['Hb','g/L','160','120','160',0]
  ]) assert.equal(compareReport(name,u,u,[v,l,h]).flag,f);
});

test('Reject unsupported units, partial/reversed intervals and ambiguous values', () => {
  for(const [u,r,v,l,h] of [
    ['g/L','g/dL','140','12','16'],['','','14','12','16'],['mg/dL','mg/dL','14','12','16'],
    ...['1e2','NaN','-1','>140','0x80','1,40','','1.0000001'].map(s=>['g/L','g/L',s,'120','160']),
    ['g/L','g/L','130','','160'],['g/L','g/L','130','160','160'],['g/L','g/L','130','160','120']
  ]) assert.equal(compareReport('Hb',u,r,[v,l,h]),null);
});

test('Isolated visit transitions, urgent exits, language reset and result review', async () => {
  const nodes = new Map();
  class Element {
    constructor(tag) { this.tag = tag; this.children = []; this.textContent = ''; }
    append(child) { this.children.push(child); }
    replaceChildren() { this.children = []; }
    setAttribute() {}
    add(child) { this.append(child); }
    focus() {}
    getContext() {return {drawImage(){},getImageData(){return {data:[13,13,13,255]};}};}
  }
  const get = id => {
    if (!nodes.has(id)) nodes.set(id,new Element(id));
    return nodes.get(id);
  };
  const byTag = tag => get('panel').children.filter(e => e.tag === tag);
  const click = (...indexes) => indexes.forEach(i => byTag('button')[i].onclick());
  const reset = () => get('reset').onclick();
  const text = () => get('panel').children.map(e => e.textContent).join(' ');
  let leave;
  Object.assign(globalThis, {
    location:{hash:''}, document:{documentElement:{},getElementById:get,createElement:tag=>new Element(tag)},
    Option:class {}, window:{addEventListener:(event,fn)=>{if(event==='pagehide') leave=fn;}}
  });
  try {
    await import('../atlas-homz/homzdoctor/visit/visit.mjs?test');
    click(0);
    assert.match(text(),/emergency services/);
    assert.equal(byTag('button').length,0);
    reset(); click(1,0,1,0); assert.match(text(),/urgently/); assert.doesNotMatch(text(),/paracetamol/);
    reset(); click(1,0,0,1); assert.match(text(),/X-ray/);
    reset(); click(1,1,0,1,0,1); assert.match(text(),/antibiotic treatment review/);
    reset(); click(1,1,0,1,1,0); assert.match(text(),/rapid group/); assert.match(text(),/paracetamol/);
    reset(); click(1,2,1,1); assert.match(text(),/urgent/);
    reset(); click(1,5);
    const country=byTag('label')[0].children[0];
    const labels=()=>byTag('div')[0].children.map(el=>el.textContent).join(' ');
    assert.match(labels(),/Panadol Advance/);
    assert.doesNotMatch(labels(),/Amoxicillin/);
    const search=byTag('label')[1].children[0];
    search.value='TeLfast 180'; search.oninput();
    assert.match(labels(),/Fexofenadine/);
    assert.doesNotMatch(labels(),/Panadol|120 mg/);
    assert.match(byTag('div')[0].children.at(-1).href,/#page=11$/);
    search.value='Amoxicillin'; search.oninput();
    assert.equal(labels(),'');
    assert.match(text(),/Status unknown/);
    search.value=''; country.value='US'; country.onchange();
    assert.match(labels(),/Prescription only/);
    assert.match(labels(),/OTC/);
    assert.doesNotMatch(labels(),/Panadol Advance/);
    const reviews=byTag('div')[0].children.filter(e=>e.tag==='button');
    reviews[0].onclick();
    assert.match(byTag('pre')[0].textContent,/Pharmacist/);
    byTag('button').at(-1).onclick();
    byTag('div')[0].children.filter(e=>e.tag==='button')[1].onclick();
    assert.match(byTag('pre')[0].textContent,/US · Rx/);
    assert.equal(byTag('label')[0].children[0].children.length,1);
    assert.doesNotMatch(byTag('pre')[0].textContent,/Pharmacist/);
    reset(); click(1,0,0,1,1);
    const input = byTag('label')[0].children[0];
    const controls=byTag('div')[0];
    let closed=0;
    globalThis.createImageBitmap=async()=>({width:2,height:3,close(){closed++;}});
    input.files=[{size:15000000}];
    await input.onchange();
    assert.ok(controls.hidden);
    input.files=[{size:33,type:'image/png',arrayBuffer:async()=>header().buffer}];
    await input.onchange();
    assert.equal(controls.hidden,false);
    assert.match(controls.children[0].textContent,/narrow tonal range/);
    const menus=controls.children.filter(c=>c.tag==='label').map(l=>l.children[0]).filter(e=>e.tag==='select');
    menus[0].value='Teeth or jaw';
    menus[1].value='Finding described';
    menus[2].value='Compare prior studies';
    controls.children.at(-1).onclick();
    assert.equal(closed,1);
    assert.match(text(),/X-ray/);
    assert.match(text(),/original image/);
    assert.match(byTag('ul')[0].children.at(-1).textContent,/Compare prior/);
    let printed=0;
    window.print=()=>printed++;
    byTag('button').at(-1).onclick();
    assert.equal(printed,1);
    byTag('button').at(-2).onclick();
    const preview=byTag('pre')[0];
    assert.doesNotMatch(preview.textContent,/Toothache/);
    const check=byTag('fieldset')[0].children[1].children[0];
    check.checked=true; check.onchange();
    assert.match(preview.textContent,/Toothache/);
    assert.equal(isVisitNote(preview.textContent),true);
    reset(); click(1,6);
    const readFile=byTag('label')[0].children[0];
    readFile.files=[{size:1000,text:async()=>preview.textContent}];
    await readFile.onchange();
    assert.equal(byTag('pre')[0].textContent,preview.textContent);
    readFile.files=[{size:66000}];
    await readFile.onchange();
    assert.match(byTag('pre')[0].textContent,/64 KiB/);
    get('language').onclick(); click(1,3);
    assert.equal(document.documentElement.dir,'rtl');
    const fields = byTag('label').map(node=>node.children[0]);
    ['Glucose','mmol/L','mg/dL','٥٫٠','٣٫٩','٥٫٥'].forEach((v,i)=>{fields[i].value=v;});
    click(0); assert.match(text(),/راجع/);
    fields[2].value = 'mmol/L';
    click(0); assert.match(text(),/داخل/);
    leave(); assert.equal(byTag('ul').length,0); assert.equal(byTag('button').length,2);
  } finally {
    for(const key of ['location','document','Option','window','createImageBitmap']) delete globalThis[key];
  }
});

function header() {
  const bytes=new Uint8Array(33);
  bytes.set([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,2,0,0,0,3]);
  return bytes;
}
test('Bound preview memory, reject unknown formats and preserve zoom geometry',()=>{
  assert.deepEqual(imageHeader(header()),{width:2,height:3,type:'image/png'});
  assert.deepEqual(imageHeader(Uint8Array.from([255,216,255,192,0,8,8,0,5,0,4,0])),{width:4,height:5,type:'image/jpeg'});
  assert.equal(imageHeader(new Uint8Array(32)),null);
  assert.equal(imageHeader(header().subarray(0,20)),null);
  const large=header();
  large[18]=large[22]=20;
  assert.equal(imageHeader(large),null);
  assert.deepEqual(viewport(1000,800,2,100,50),[500,200,500,400]);
});

test('Egyptian OTC snapshot contains unique mapped entries across product forms',()=>{
  assert.equal(new Set(egyptOTC.map(r=>r[1])).size,97);
  assert.equal(egyptOTC.length,97);
  assert.ok(egyptOTC.every(([page,name])=>page>=1 && page<=29 && /\d/.test(name)));
  assert.equal(egyptOTC.filter(([page,name])=>page===22 && name.startsWith('Daktarin')).length,2);
  assert.ok(egyptOTC.some(([page,name])=>page===4 && name.includes('Duphalac')));
});

test('Preview statistics exclude transparency and count near-clipped values',()=>{
  assert.equal(previewMetrics([1,2,3,0]),null);
  assert.deepEqual(previewMetrics([0,0,0,255,255,255,255,255,15,15,15,0]),{low:0,high:255,span:255,extremes:100});
  assert.deepEqual(previewMetrics([100,100,100,255]),{low:100,high:100,span:0,extremes:0});
});

test('Reject unrelated files or direction overrides on note import',()=>{
  const title='مذكرة أعدّها المريض · بدون تشخيص أو وصفة';
  assert.equal(isVisitNote(title+'\n\nطبيب'),true);
  assert.equal(isVisitNote(title+'\n\n\u202eExample'),false);
  assert.equal(isVisitNote('unrelated file'),false);
});
