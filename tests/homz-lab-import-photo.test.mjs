// The box on the case page, driven the way a person drives it: choose a photo,
// press Read, and press Add. What the reader was unsure of arrives as a box to
// fill in, not as a number, and only confirmed values reach the form.

import test from 'node:test';
import assert from 'node:assert/strict';

/* A DOM small enough to see through: elements made by the module are real
   objects with children and listeners, so the test can type into them and click
   them, and the assertions read what the module actually did. */
function makeDom() {
  const doc = {
    createElement(tag) {
      const el = {
        tagName: String(tag).toUpperCase(),
        children: [],
        listeners: {},
        className: '',
        attrs: {},
        hidden: false,
        value: '',
        textContent: '',
        classList: { toggle() {} },
        appendChild(child) { this.children.push(child); child.parent = this; return child; },
        replaceChildren() { this.children = []; },
        setAttribute(k, v) { this.attrs[k] = v; },
        addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); },
        fire(type, extra = {}) { for (const fn of this.listeners[type] || []) fn({ preventDefault() {}, ...extra }); },
        querySelector() { return null; },
        querySelectorAll() { return []; },
      };
      Object.defineProperty(el, 'innerHTML', {
        get() { return this._html || ''; },
        set(html) {
          this._html = html;
          /* The four controls the module queries for after setting the markup. */
          this.controls = {
            'input[type="file"]': Object.assign(doc.createElement('input'), { files: [] }),
            textarea: doc.createElement('textarea'),
            '[data-run]': doc.createElement('button'),
            '[data-status]': doc.createElement('p'),
            '[data-preview]': Object.assign(doc.createElement('div'), { hidden: true }),
          };
          this.controls['input[type="file"]'].type = 'file';
          this.querySelector = (sel) => this.controls[sel] || null;
        },
      });
      return el;
    },
    querySelectorAll() { return []; },
    head: { appendChild() {} },
  };
  return doc;
}

test('a photo is read, an unsure number arrives as a box, and only confirmed values are added', async () => {
  const dom = makeDom();
  globalThis.document = dom;
  globalThis.window = {};
  const { mountLabImport } = await import('../atlas-homz/homzdoctor/lab-import.mjs');

  const added = [];
  const host = dom.createElement('div');
  const reads = [];
  const mount = mountLabImport({
    host,
    addLabRow: (...args) => added.push(args),
    t: (key, fallback) => fallback || ({
      labOcrLow: 'the reader was unsure of this number, so it is left for you',
      labOcrMissing: 'this number could not be found in the picture, so it is left for you',
      labOcrFill: 'read this number yourself',
    }[key] || key),
    esc: (s) => s,
    max: 12,
    save: () => {},
    engine: async () => async () => ({ text: '', blocks: [] }),
    ocrModule: { cropOf: () => '' },
    readImage: async ({ file }) => {
      reads.push(file.name);
      return {
        ok: true, blanks: 1, skipped: 2,
        canvas: { toDataURL: () => 'data:image/png;base64,AA', ownerDocument: dom },
        rows: [
          { name: 'Hemoglobin', value: 11.2, unit: 'g/dL', conf: 96, box: { x0: 0, y0: 0, x1: 9, y1: 9 }, reason: '' },
          { name: 'Creatinine', value: null, unit: 'mg/dL', conf: 41, box: { x0: 0, y0: 20, x1: 9, y1: 29 }, reason: 'low_confidence' },
        ],
      };
    },
  });

  const fileInput = mount.box.controls['input[type="file"]'];
  fileInput.files = [{ name: 'report.jpg', type: 'image/jpeg', size: 900000 }];
  await mount.run();

  assert.deepEqual(reads, ['report.jpg']);

  const preview = mount.box.controls['[data-preview]'];
  assert.equal(preview.hidden, false);
  const list = preview.children.find((c) => c.className === 'hd-lab-ocr-rows');
  assert.ok(list, 'the rows are listed beside the picture');
  const rows = list.children;
  assert.equal(rows.length, 2);

  /* The unsure row is an input, with the sentence that says why. */
  const fill = rows[1].children.find((c) => c.tagName === 'INPUT');
  assert.ok(fill, 'a value below the floor is a box to fill in, not a number');
  assert.equal(fill.value, '');
  const why = rows[1].children.find((c) => c.className && c.className.includes('hd-warn'));
  assert.ok(why && /unsure/.test(why.textContent));

  /* Add before typing: unresolved rows must not silently disappear. */
  const add = preview.children[preview.children.length - 1];
  add.fire('click');
  assert.equal(added.length, 0);
  fill.value = '1.1';
  fill.fire('input');
  add.fire('click');
  assert.equal(added.length, 2);
  assert.equal(added[0][0], 'Hemoglobin');
  assert.equal(added[0][1], '11.2');
  assert.equal(added[1][1], '1.1');
});

test('a number typed into an unsure row is the number that reaches the form', async () => {
  const dom = makeDom();
  globalThis.document = dom;
  globalThis.window = {};
  const { mountLabImport } = await import('../atlas-homz/homzdoctor/lab-import.mjs');

  const added = [];
  const mount = mountLabImport({
    host: dom.createElement('div'),
    addLabRow: (...args) => added.push(args),
    t: (key, fallback) => fallback || ({
      labOcrLow: 'the reader was unsure of this number, so it is left for you',
      labOcrMissing: 'this number could not be found in the picture, so it is left for you',
      labOcrFill: 'read this number yourself',
    }[key] || key),
    esc: (s) => s,
    max: 12,
    save: () => {},
    engine: async () => async () => ({ text: '', blocks: [] }),
    ocrModule: { cropOf: () => '' },
    readImage: async () => ({
      ok: true, blanks: 1, skipped: 0,
      canvas: { toDataURL: () => 'data:image/png;base64,AA', ownerDocument: dom },
      rows: [{ name: 'Creatinine', value: null, unit: 'mg/dL', conf: 41, box: { x0: 0, y0: 0, x1: 9, y1: 9 }, reason: 'low_confidence' }],
    }),
  });

  mount.box.controls['input[type="file"]'].files = [{ name: 'r.png', type: 'image/png', size: 1000 }];
  await mount.run();
  const preview = mount.box.controls['[data-preview]'];
  const list = preview.children.find((c) => c.className === 'hd-lab-ocr-rows');
  const fill = list.children[0].children.find((c) => c.tagName === 'INPUT');
  fill.value = '1,1';
  fill.fire('input');
  preview.children[preview.children.length - 1].fire('click');

  assert.equal(added.length, 1);
  assert.equal(added[0][0], 'Creatinine');
  assert.equal(added[0][1], '1.1');
});

test('manual OCR accepts decimal, never exponent, hexadecimal or grouped ambiguity',async()=>{
 const {parseManualLabValue}=await import('../atlas-homz/homzdoctor/lab-import.mjs');
 for(const x of ['','0x11','1e2','1,234','Infinity','   '])assert.equal(parseManualLabValue(x),null,x);
 for(const [x,v] of [['1,1',1.1],['١٫١',1.1],['-0.25',-0.25],['.2',.2]])assert.equal(parseManualLabValue(x),v,x);
});
test('text import forwards range units, and refuses detached reference diagnostics',async()=>{
 const dom=makeDom();globalThis.document=dom;globalThis.window={};
 const {mountLabImport}=await import('../atlas-homz/homzdoctor/lab-import.mjs');
 const {readLabReport}=await import('../lib/homz/lab-report.mjs');
 const added=[];
 const mount=mountLabImport({host:dom.createElement('div'),addLabRow:(...args)=>added.push(args),t:k=>k,esc:s=>s,max:12,save:()=>{},read:readLabReport});
 const paste=mount.box.controls.textarea;
 const preview=mount.box.controls['[data-preview]'];
 paste.value='Hb 140 g/L 120-160 g/dL';await mount.run();preview.children.at(-1).fire('click');
 assert.deepEqual(added[0].slice(0,7),['Hb','140','g/L','120','160','','g/dL']);
 const n=added.length;paste.value='Hb 140 g/L\nheader\nRange: 120-160';await mount.run();preview.children.at(-1).fire('click');assert.equal(added.length,n);
});
test('OCR import forwards verified printed range unit to editable row',async()=>{
 const dom=makeDom();globalThis.document=dom;globalThis.window={};
 const {mountLabImport}=await import('../atlas-homz/homzdoctor/lab-import.mjs');
 const added=[];const mount=mountLabImport({host:dom.createElement('div'),addLabRow:(...a)=>added.push(a),t:k=>k,esc:s=>s,max:12,save:()=>{},engine:async()=>async()=>({}),ocrModule:{cropOf:()=>''},
 readImage:async()=>({ok:true,canvas:{toDataURL:()=> 'data:image/png;base64,AA'},rows:[{name:'Hb',value:140,unit:'g/L',ref_low:120,ref_high:160,ref_unit:'g/dL',conf:98}]})});
 mount.box.controls['input[type="file"]'].files=[{name:'synthetic.png',type:'image/png',size:1}];await mount.run();mount.box.controls['[data-preview]'].children.at(-1).fire('click');assert.deepEqual(added[0].slice(0,7),['Hb','140','g/L','120','160','','g/dL']);
});
