import {practiceCases,practiceInput,identifyPractice,solvePreview,inputLimit} from './practice-core-v1.mjs';
import {copy} from './practice-copy-v1.mjs';
const host=document.getElementById('denta-practice');
if(host) mount(host);
function mount(host) {
  const lang=(document.documentElement.lang||'en').toLowerCase(),t=copy[lang]||copy.en;
  const fmt=new Intl.NumberFormat(lang,{maximumFractionDigits:2});
  const add=(tag,par,txt)=>{
    const node=document.createElement(tag);
    if(txt!==undefined)node.textContent=txt;
    par.append(node);return node;
  };
  const btn=(par,txt,fn)=>{
    const x=add('button',par,txt);x.type='button';x.addEventListener('click',fn);return x;
  };
  const box=(tag,par,cl)=>{
    const n=add(tag,par);n.className=cl;return n;
  };
  host.replaceChildren();
  const heading=add('h2',host,t[0]);heading.id='denta-practice-heading';
  host.setAttribute('aria-labelledby',heading.id);
  add('p',host,t[1]);box('p',host,'practice-warning').textContent=t[2];
  const layout=box('div',host,'practice-layout'),controls=box('div',layout,'practice-controls'),
    visual=box('div',layout,'practice-visual');
  const label=add('label',controls,t[3]);
  const choice=add('select',label);choice.id='practice-case';
  practiceCases.forEach((v,i)=>{const o=add('option',choice,t[4+i]);o.value=v;});
  const spacing=add('label',controls,t[9]),slider=add('input',spacing),sliderText=add('span',spacing);
  slider.type='range';slider.min='0.5';slider.max='2';slider.step='0.25';slider.value='0.75';slider.id='practice-offset';
  slider.setAttribute('aria-describedby','practice-help');
  sliderText.className='practice-offset-value';const units=x=>fmt.format(x)+' mm';
  const help=add('p',controls,t[10]);help.id='practice-help';
  const file=add('input',controls);file.type='file';file.accept='.stl,model/stl';file.hidden=true;file.id='practice-file';
  btn(controls,t[7],download);btn(controls,t[8],()=>file.click());
  const status=add('p',controls,t[26]);status.setAttribute('role','status');status.id='practice-status';
  const canvas=add('canvas',visual,t[23]);canvas.id='practice-canvas';canvas.setAttribute('aria-label',t[23]);
  const ctx=canvas.getContext('2d');
  const viewBar=box('div',visual,'practice-view-controls'),turn=[t[19],t[20],t[21],t[22]];
  turn.forEach((text,i)=>btn(viewBar,text,()=>{if(i===0)yaw-=.36;else if(i===1)yaw+=.36;else if(i===2)pitch+=.38;else home();draw();}));
  const legend=box('div',visual,'practice-legend');
  box('span',legend,'practice-prep-legend').textContent=t[13];box('span',legend,'practice-plan-legend').textContent=t[14];
  const summary=box('dl',host,'practice-measures');
  function measure(i,key){
    const metric=add('div',summary);add('dt',metric,t[i]);const result=add('dd',metric,'–');
    result.id='practice-'+key;return result;
  }
  const values={input:measure(11,'dimensions'),output:measure(12,'envelope'),faces:measure(15,'facets'),span:measure(16,'gap')};
  add('p',host,t[25]);
  let state=null,buff=null,epoch=0,yaw=0,pitch=0,drag=null;
  function home(){yaw=.68;pitch=.63;}
  function calc(){
    sliderText.textContent=units(Number(slider.value));slider.setAttribute('aria-valuetext',sliderText.textContent);
    if(!buff){state=null;values.span.parentElement.hidden=true;for(const x of Object.values(values))x.textContent='–';draw();return;}
    const kind=choice.value==='bridge'?'bridge':'crown';
    try {state=solvePreview(buff,kind,Number(slider.value));}
    catch {state=null;status.textContent=t[28];}
    const size=b=>b.size.map(fmt.format).join(' × ')+' mm';
    values.input.textContent=state?size(state.inputBounds):'–';
    values.output.textContent=state?size(state.previewBounds):'–';
    values.faces.textContent=state?fmt.format(state.triangles):'–';
    values.span.parentElement.hidden=!state||state.span===null;
    values.span.textContent=state&&state.span!==null?units(state.span):'–';
    draw();
  }
  function input(v){buff=practiceInput(v).buffer;home();status.textContent=t[17];calc();}
  const loadSample=()=>{epoch++;file.value='';input(choice.value);};
  choice.addEventListener('change',loadSample);
  btn(controls,t[30],loadSample);
  slider.addEventListener('input',calc);
  file.addEventListener('change',async()=>{
    const token=++epoch,picked=file.files[0];file.value='';
    const reject=()=>{buff=null;status.textContent=t[18];calc();};
    if(!picked)return;
    if(picked.size>inputLimit||picked.size<84){reject();return;}
    try {
      const b=await picked.arrayBuffer(),id=identifyPractice(b);
      if(token!==epoch)return;
      if(!id){reject();return;}
      buff=b;choice.value=id;home();status.textContent=t[17];calc();
    } catch {if(token===epoch)reject();}
  });
  function download(){
    const url=URL.createObjectURL(new Blob([practiceInput(choice.value)],{type:'model/stl'}));
    const a=document.createElement('a');a.href=url;a.download='dentaloop-practice-'+choice.value+'.stl';
    a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
  }
  function draw(){
    if(!ctx)return;
    const rect=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);
    const w=Math.round(rect.width*dpr),h=Math.round(rect.height*dpr);
    if(w<1||h<1)return;
    if(canvas.width!==w)canvas.width=w;
    if(canvas.height!==h)canvas.height=h;
    ctx.fillStyle='#0b1b2a';ctx.fillRect(0,0,w,h);
    if(!state)return;
    const lo=state.inputBounds.min.map((x,i)=>Math.min(x,state.previewBounds.min[i]));
    const hi=state.inputBounds.max.map((x,i)=>Math.max(x,state.previewBounds.max[i]));
    const center=lo.map((x,i)=>(x+hi[i])/2),r=Math.hypot(...lo.map((x,i)=>hi[i]-x))/2;
    const scale=Math.min(w,h)*.42/r,c=Math.cos(yaw),s=Math.sin(yaw),p=Math.cos(pitch),q=Math.sin(pitch);
    function project(v){
      const x=v[0]-center[0],z=v[1]-center[1],y=v[2]-center[2],z1=-s*x+c*z;
      return [c*x+s*z,p*y-q*z1,q*y+p*z1];
    }
    const terrain=[];
    function faces(mesh,flag){
      for(const t of mesh) {
        const xyz=t.map(project),[a,b,c]=xyz,u=b.map((x,i)=>x-a[i]),v=c.map((x,i)=>x-a[i]);
        const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],m=Math.hypot(...n);
        if(!m||n[2]<=0)continue;
        const shade=.48+.46*Math.abs((-.4*n[0]+.57*n[1]+.71*n[2])/m);
        terrain.push({xyz,depth:xyz.reduce((s,v)=>s+v[2],0)/3,shade,flag});
      }
    }
    faces(state.prepMesh,false);faces(state.output,true);
    terrain.sort((a,b)=>a.depth-b.depth);
    for(const {xyz,shade,flag} of terrain){
      const rgb=flag?[82,221,240]:[242,210,156],clr=rgb.map(x=>Math.floor(x*shade)).join(',');
      ctx.beginPath();xyz.forEach(([x,y],i)=>i?ctx.lineTo(w*.5+x*scale,h*.5-y*scale):ctx.moveTo(w*.5+x*scale,h*.5-y*scale));
      ctx.closePath();ctx.fillStyle='rgba('+clr+','+(flag?'.58':'1')+')';ctx.fill();
      if(flag){ctx.strokeStyle='rgba(101,232,255,.15)';ctx.lineWidth=dpr*.55;ctx.stroke();}
    }
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return;drag=[e.pointerId,e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    if(drag?.[0]!==e.pointerId)return;yaw+=(e.clientX-drag[1])*.009;pitch+=(e.clientY-drag[2])*.009;
    drag=[e.pointerId,e.clientX,e.clientY];draw();
  });
  for(const k of ['pointercancel','pointerup','lostpointercapture']){
    canvas.addEventListener(k,e=>{if(drag?.[0]===e.pointerId)drag=null;});
  }
  if(typeof ResizeObserver==='function')new ResizeObserver(draw).observe(canvas);
  else window.addEventListener('resize',draw);
  input(choice.value);
}
