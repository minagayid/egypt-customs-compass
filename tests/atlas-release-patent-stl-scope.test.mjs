import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
test('manual patent providers carry the typed query and show no number we did not fetch',()=>{
 const s=read('atlas-pages/innovator.js'),start=s.indexOf('    var EP = {'),end=s.indexOf('    /* end of the public-patents panel */',start);
 const element=tag=>({tag,children:[],append(...nodes){this.children.push(...nodes)},before(node){this.children.push(node)},setAttribute(k,v){this[k]=v},addEventListener(){},replaceChildren(...nodes){this.children=nodes},focus(){}});
 const topic='solar panel cleaning brush',enc=encodeURIComponent(topic);
 const ctx={document:{documentElement:{lang:'ar'},createElement:element},srcEl:element('div')};
 runInNewContext(s.slice(start,end),ctx);
 ctx.paintPatentLinks(topic);
 /* Found by kind, not by position: the panel gained a line for the register states,
   and an index-based test would pin the panel's shape instead of its meaning. */
 const linksList=ctx.epPanel.children.find(n=>n.tag==='ul');
 const links=linksList.children.map(n=>n.children[0]);
 /* The person's own browser opens the register, so the query travels in the link. */
 assert.deepEqual(links.map(x=>x.href),[
   'https://patents.google.com/?q='+enc,
   'https://worldwide.espacenet.com/patent/search?q='+enc,
   'https://www.lens.org/lens/search/patent/list?q='+enc]);
 assert(links.every(x=>x.target==='_blank'&&x.rel==='noopener noreferrer'));
 /* The sentence says the results are read over there, not here, and that nothing was fetched. */
 const lead=ctx.epPanel.children[1].textContent;
 assert.match(lead,/مش بتتبحث هنا/);
 const intro=ctx.epPanel.children[2].textContent;
 assert.match(intro,/مش عندنا/);
 assert.match(intro,/مجابتش حاجة/);
 /* A count, a title or a preview we did not fetch would be invented, so none is printed. */
 assert.doesNotMatch(intro,/\d/);
 assert(links.every(x=>!/\d/.test(x.textContent)));
});
test('before a search the same links open the registers without a query and leak no placeholder',()=>{
 const s=read('atlas-pages/innovator.js'),start=s.indexOf('    var EP = {'),end=s.indexOf('    /* end of the public-patents panel */',start);
 const element=tag=>({tag,children:[],append(...nodes){this.children.push(...nodes)},before(node){this.children.push(node)},setAttribute(k,v){this[k]=v},addEventListener(){},replaceChildren(...nodes){this.children=nodes},focus(){}});
 const ctx={document:{documentElement:{lang:'en'},createElement:element},srcEl:element('div')};
 runInNewContext(s.slice(start,end),ctx);
 ctx.paintPatentLinks('');
 const linksList=ctx.epPanel.children.find(n=>n.tag==='ul');
 const links=linksList.children.map(n=>n.children[0]);
 assert.match(ctx.epPanel.children[1].textContent,/Not searched here/);
 assert.deepEqual(links.map(x=>x.href),['https://patents.google.com/','https://worldwide.espacenet.com/patent/search','https://www.lens.org/lens/search/patent/list']);
 assert(links.every(x=>!/\{name\}/.test(x.textContent)&&x.textContent.length>2));
});
test('both STL reports explicitly exclude intersections and implementation leaves that limit visible',()=>{
 // One script now, served to every language: the Arabic copy this used to loop over is gone, and
 // the Arabic page loading this same file is asserted in dentaloop-stl-topology.
 {
  const s=read('atlas-dentaloop/lab/denta.js');
  const start=s.indexOf('var STL_SCOPE='),end=s.indexOf('function fileInfo()',start);
  const ctx=runInNewContext(s.slice(start,end)+';STL_SCOPE');
  assert.equal(Object.keys(ctx).length,8);assert.equal(new Set(Object.values(ctx)).size,8);
  assert.match(s.slice(end,end+1200),/stl-scope-note.*edgeInfo/);
  assert.match(s,/exact-edge counts do not detect surface intersections or validate fit or milling readiness/);
 }
});

test('the patents panel is written in Hindi and Chinese, not left in English inside those pages', () => {
  /* The Innovator page itself is still a stub in both languages, so this is the
     only place the fallback shows: build the panel with each lang and read it. */
  const s = read('atlas-pages/innovator.js');
  const start = s.indexOf('    var EP = {'), end = s.indexOf('    /* end of the public-patents panel */', start);
  const element = (tag) => ({tag, children: [], append(...nodes) { this.children.push(...nodes); }, before(node) { this.children.push(node); }, setAttribute(k, v) { this[k] = v; }, addEventListener() {}, replaceChildren(...nodes) { this.children = nodes; }, focus() {}});
  const build = (lang) => {
    // patentPending and patentIndexAt are declared above the sliced region in innovator.js, so the
    // sandbox needs them:
    // panel reads them to say whether the register is still reading a topic and when it last did.
    const ctx = {document: {documentElement: {lang}, createElement: element}, srcEl: element('div'), patentPending: false, patentIndexAt: ''};
    runInNewContext(s.slice(start, end), ctx);
    return ctx;
  };
  const en = build('en').epPanel.children[1].textContent;
  for (const [lang, marker] of [['hi', /नहीं खोजा जाता/], ['zh-hans', /这里不检索/]]) {
    const ctx = build(lang);
    const lead = ctx.epPanel.children[1].textContent;
    assert.notEqual(lead, en, lang + ' does not fall back to the English lead');
    assert.match(lead, marker, lang + ' lead is in its own language');
    const links = ctx.epPanel.children[3].children.map((n) => n.children[0]);
    assert.ok(links.every((a) => !/with this query/.test(a.textContent || '')), lang + ' link copy is not English');
  }
});

test('an empty patent answer is never "there are no patents", in any language', () => {
  const s = read('atlas-pages/innovator.js');
  const start = s.indexOf('    var EP = {'), end = s.indexOf('    /* end of the public-patents panel */', start);
  const element = (tag) => ({tag, children: [], append(...nodes) { this.children.push(...nodes); }, before(node) { this.children.push(node); }, setAttribute(k, v) { this[k] = v; }, addEventListener() {}, replaceChildren(...nodes) { this.children = nodes; }, focus() {}});
  const build = (lang) => {
    // patentPending and patentIndexAt are declared above the sliced region in innovator.js, so the
    // sandbox needs them:
    // panel reads them to say whether the register is still reading a topic and when it last did.
    const ctx = {document: {documentElement: {lang}, createElement: element}, srcEl: element('div'), patentPending: false, patentIndexAt: ''};
    runInNewContext(s.slice(start, end), ctx);
    return ctx;
  };
  const en = build('en');
  const emptyEn = en.paintPatentState([], 'empty') || en.epPanel.children[1].textContent;
  assert.match(emptyEn, /answered and returned no patent/, 'an answered empty says the register answered');
  assert.doesNotMatch(emptyEn, /^No patents exist/, 'and never claims there are none');
  const failedEn = build('en');
  failedEn.paintPatentState([], 'failed');
  assert.match(failedEn.epPanel.children[1].textContent, /did not answer in time/);
  assert.match(failedEn.epPanel.children[1].textContent, /Nothing is concluded/);
  for (const lang of ['ar', 'de', 'es', 'fr', 'ru', 'hi', 'zh-hans']) {
    const ctx = build(lang);
    ctx.paintPatentState([], 'empty');
    const lead = ctx.epPanel.children[1].textContent;
    assert.ok(lead && !/answered and returned no patent/.test(lead), lang + ' has its own empty sentence');
    ctx.paintPatentState([], 'failed');
    const failed = ctx.epPanel.children[1].textContent;
    assert.ok(failed && failed !== lead, lang + ' says the two cases differently');
  }
});
