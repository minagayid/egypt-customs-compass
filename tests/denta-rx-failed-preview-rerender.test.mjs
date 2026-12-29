import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../atlas-dentaloop/lab/denta.js',import.meta.url),'utf8');
function fn(n){const i=src.indexOf('function '+n+'('),j=src.indexOf('\n}',i)+2;assert.ok(i>=0&&j>i);return src.slice(i,j)}
const exact=['rxText','rxSection','rxFail','rxPick'].map(fn).join('\n');
function fixture(){
 const reads=[],images=[],clears=[],notices=[];
 let box={hidden:true},canvas={hidden:true,width:100,height:50,getContext:()=>({clearRect:()=>clears.push('clear')})};
 class Reader{constructor(){reads.push(this)}readAsDataURL(x){this.file=x}}
 class Image{constructor(){images.push(this)}set src(v){this.value=v}}
 const c=vm.createContext({rx:null,rxGen:0,FileReader:Reader,Image,document:{getElementById:id=>id==='rx-box'?box:id==='rx-canvas'?canvas:null},T:k=>k,esc:String,rxDraw(){box.hidden=false;canvas.hidden=false},rxSay(){notices.push(c.rxText())},rxCompare:()=>''});
 vm.runInContext(exact,c);
 const pick=label=>c.rxPick({label});
 const success=i=>{reads[i].result='fictional';reads[i].onload();images[i].onload()};
 const hidden=()=>/id="rx-box" hidden/.test(c.rxSection());
 function rerender(){box={hidden:hidden()};canvas={hidden:true,width:100,height:50,getContext:()=>({clearRect:()=>clears.push('clear')})}}
 return {c,reads,images,clears,notices,pick,success,hidden,rerender,box:()=>box};
}
test('initial no file and initial corrupt choice remain hidden through rerender',()=>{
 const f=fixture();assert.equal(f.hidden(),true);f.pick('corrupt');f.reads[0].onerror();assert.equal(f.notices.at(-1),'rx_bad');assert.equal(f.hidden(),true);f.rerender();assert.equal(f.box().hidden,true);
});
test('after drawn preview, current corrupt choice retains the visible blank box across rerender',()=>{
 const f=fixture();f.pick('good');f.success(0);assert.equal(f.box().hidden,false);
 f.pick('corrupt');f.reads[1].onerror();assert.equal(f.notices.at(-1),'rx_bad');assert.equal(f.clears.length,1);assert.equal(f.box().hidden,false);
 assert.equal(f.hidden(),false);f.rerender();assert.equal(f.box().hidden,false);
});
test('a second failed choice after bad-state rerender retains the box and error status',()=>{
 const f=fixture();f.pick('good');f.success(0);f.pick('corrupt');f.reads[1].onerror();f.rerender();
 f.pick('second corrupt');f.reads[2].result='fictional';f.reads[2].onload();f.images[2].onerror();
 assert.equal(f.notices.at(-1),'rx_bad');assert.equal(f.hidden(),false);f.rerender();assert.equal(f.box().hidden,false);
});
test('stale failure cannot overwrite later valid choice',()=>{
 const f=fixture();f.pick('older');f.pick('newer');f.success(1);f.reads[0].onerror();
 assert.equal(f.c.rx.bad,false);assert.equal(f.box().hidden,false);assert.equal(f.clears.length,0);
});
