import test from 'node:test';
import assert from 'node:assert/strict';
import { navCurrentFindings } from './nav-current.mjs';
const route='/ar/dentaloop/';
const A10='A10-aria-current-nav', A11='A11-aria-current-matches-url', A15='A15-control-name';
const fixture=(open,width)=>({responsive:true,disclosure:{count:1,open,visible:width<=380,summaryCount:1,summaryVisible:width<=380,summaryExposed:true,summaryName:'Projects',summaryWidth:100,summaryHeight:44,summaryDisabled:false},links:['desktop','mobile'].flatMap(group=>[{href:route,target:route,current:'page',group,visible:group==='desktop'?width>380:width<=380&&open,exposed:true},{href:'/ar/customs/',target:'/ar/customs/',current:null,group,visible:group==='desktop'?width>380:width<=380&&open,exposed:true}])});
for(const [name,width,phase,mut,want] of [
 ['desktop mutually exclusive',1440,'normal',s=>s,null],
 ['mobile closed',360,'closed',s=>s,null],
 ['mobile opened',360,'opened',s=>s,null],
 ['hidden duplicate',1440,'normal',s=>{s.links[3].current='page';return s},A10],
 ['hidden missing',1440,'normal',s=>{s.links[2].current=null;return s},A10],
 ['hidden wrong marker',1440,'normal',s=>{s.links[2].current='true';return s},A10],
 ['hidden wrong target',1440,'normal',s=>{s.links[2].current=null;s.links[3].current='page';return s},A11],
 ['visible duplicate',360,'opened',s=>{s.links[3].current='page';return s},A10],
 ['visible missing',360,'opened',s=>{s.links[2].current=null;return s},A10],
 ['visible wrong target',360,'opened',s=>{s.links[2].current=null;s.links[3].current='page';return s},A11],
 ['visible wrong value',360,'opened',s=>{s.links[2].current='true';return s},A10],
 ['desktop leak in mobile',360,'opened',s=>{s.links[0].visible=true;return s},A10],
 ['closed link leak',360,'closed',s=>{s.links[2].visible=true;return s},A10],
 ['disclosure not closed',360,'closed',s=>{s.disclosure.open=true;return s},A10],
 ['disclosure not opened',360,'opened',s=>{s.disclosure.open=false;return s},A10],
 ['hidden summary',360,'closed',s=>{s.disclosure.summaryVisible=false;return s},A10],
 ['unnamed summary',360,'closed',s=>{s.disclosure.summaryName='';return s},A15],
 ['missing summary',360,'closed',s=>{s.disclosure.summaryCount=0;return s},A10],
 ['disabled summary',360,'closed',s=>{s.disclosure.summaryDisabled=true;return s},A10],
 ['undersized summary',360,'closed',s=>{s.disclosure.summaryHeight=30;return s},A10],
 ['inaccessible rendered current',360,'opened',s=>{s.links[2].exposed=false;return s},A10],
 ['hidden copy missing route',1440,'normal',s=>{s.links[2].href='/ar/other/';s.links[2].target='/ar/other/';s.links[2].current=null;return s},A10],
 ['missing rendered current',360,'opened',s=>{s.links[2].visible=false;return s},A10],
 ['duplicate disclosure',360,'closed',s=>{s.disclosure.count=2;return s},A10],
 ['generic single nav with current',360,'normal',s=>({responsive:false,disclosure:null,links:[{href:route,target:route,current:'page',group:'single',visible:true,exposed:true}]}),null],
 ['generic page not offered in nav',360,'normal',s=>({responsive:false,disclosure:null,links:[{href:'/other/',target:'/other/',current:null,group:'single',visible:true,exposed:true}]}),null],
 ['generic hidden current',360,'normal',s=>({responsive:false,disclosure:null,links:[{href:route,target:route,current:'page',group:'single',visible:false,exposed:true}]}),A10],
]) test(name,()=>{
 const got=navCurrentFindings(mut(fixture(phase==='opened',width)),route,width,phase);
 if(want) assert.ok(got.some(f=>f.assertion===want),JSON.stringify(got)); else assert.deepEqual(got,[]);
});
