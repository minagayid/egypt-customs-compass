import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

// One script now. The date rules are the same in every language, so running them once is the
// whole of what the two-tree loop was testing; the Arabic page loading this same script is
// asserted in dentaloop-stl-topology, and the Arabic strings it shows come from its dictionary.
{
  const relative = name => new URL('../atlas-dentaloop/lab/'+name, import.meta.url);
  test('lab (every locale, one script): order calendar accepts real days and rejects rollovers', async () => {
    const src=await readFile(relative('lab-order.js'),'utf8');
    const ctx={module:{exports:{}}};
    vm.runInNewContext(src,ctx);
    for (const [d,accepted] of [['2028-02-29',true],['2099-02-29',false],['2099-04-31',false],['2099-04-30',true],['2099-01-00',false],['2099-4-30',false],['',false]]) {
      assert.equal(ctx.module.exports.isDate(d), accepted, d);
    }
  });
  test('lab (every locale, one script): older order stays hidden and unchanged; new storage is chart-only', async () => {
    const src=await readFile(relative('denta.js'),'utf8');
    const start=src.indexOf('var OLD_CASE_KEY='), end=src.indexOf('function pickLang');
    assert.ok(start>=0&&end>start);
    const old='atlas.dentaloop.case',current='atlas.dentaloop.chart.v2';
    const state={lang:'en',sel:[]};
    const legacy=JSON.stringify({v:1,perm:true,sel:[11],order:{notes:'QA_OLD_NEVER_RESTORE'}});
    const values=new Map([[old,legacy]]);
    let block=false;
    const context={st:state,N:{ORDER:{upper:[11],lower:[31],upperP:[51],lowerP:[71]}},
      localStorage:{getItem:k=>values.get(k)??null,setItem:(k,v)=>{if(block)throw new Error('blocked fixture');values.set(k,v);}}};
    vm.runInNewContext(src.slice(start,end),context);
    assert.equal(context.restoreCase(),true);
    assert.deepEqual(Array.from(state.sel),[11]);
    assert.equal(state.order,undefined);
    state.order={notes:'QA_NEW_NEVER_SAVE'};
    assert.equal(context.saveCase(),true);
    assert.equal(values.get(old),legacy);
    assert.doesNotMatch(values.get(current),/QA_|order/);
    block=true;
    assert.equal(context.saveCase(),false);
    assert.equal(values.get(old),legacy);
  });
}
