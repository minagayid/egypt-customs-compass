// Local review of segmented practice dies. No file names or mesh vertices in exports.
(() => {
  const host = document.getElementById('arch-review');
  if (!host) return;
  const ar = document.documentElement.lang === 'ar';
  const t = (en, arabic) => ar ? arabic : en;
  const studio = window.AtlasCrownStudio;
  const order = '18 17 16 15 14 13 12 11 21 22 23 24 25 26 27 28 48 47 46 45 44 43 42 41 31 32 33 34 35 36 37 38'.split(' ');
  const reasons = {
    missing:t('Needs a segmented die','مطلوب ملف منفصل للتحضير'),
    implant:t('Implant site • verify scan body and interface in lab CAD','موضع زرعة • راجع جسم المسح والوصلة مع المعمل'),
    precision_review:t('Original scan only • small features collapse at design precision. Review the margin in CAD.','المسح الأصلي فقط • تفاصيل دقيقة بتضيع عند تحويل الدقة. راجع خط النهاية في برنامج التصميم.'),
    scan_only:t('Scan only • no open margin. Export the isolated preparation with its margin.','عرض المسح فقط • مفيش حافة مفتوحة. صدّر التحضير منفصل بخط النهاية.'),
    degenerate:t('Zero-area triangle. Review the original mesh and re-export.','مثلث مساحته صفر. راجع المجسّم الأصلي وصدّره من جديد.'),
    invalid:t('Check mesh, scale and open margin','راجع المجسّم والمقياس وخط النهاية المفتوح'),
    preview:t('Shell preview','معاينة التاج'),
    large:t('Reduce to 12 MiB and 100k faces per unit','قلّل حجم كل وحدة إلى ١٢ ميجابايت و١٠٠ ألف مثلث')
  };
  host.innerHTML = `
    <h2>${t('Multi-unit and full-arch review','مراجعة عدة أسنان أو فك كامل')}</h2>
    <p>${t('Choose positions or load a batch. Use non-patient STL, OBJ or PLY files named by FDI (11.stl, 12.obj). Export one isolated preparation per file from the same scan in mm, with +Y toward the chewing surface. Files stay on this device.', 'اختار المواضع أو افتح ملفات تدريبية مع بعض من غير بيانات مرضى. سمّي كل ملف برقم السن بنظام FDI مثل 11.stl و12.obj. صدّر كل تحضير منفصل من نفس المسح بالمليمتر باتجاه سطح المضغ على المحور ‎+Y. الملفات بتفضل على جهازك.')}</p>
    <div class="cs-actions">
      <button class="btn small" data-top>${t('Upper arch','الفك العلوي')}</button>
      <button class="btn small" data-bottom>${t('Lower arch','الفك السفلي')}</button>
      <button class="btn ghost small" data-reset>${t('Clear batch','مسح المجموعة')}</button>
    </div>
    <div dir="ltr" style="display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:4px;margin:12px 0">
    ${order.map(f=>`<button type="button" style="min-height:40px;border:1px solid #809c93;border-radius:8px;cursor:pointer" aria-pressed="false" data-fdi="${f}">${f}</button>`).join('')}</div>
    <p>${t('Tap each site to cycle through crown, implant plan, and off. The example replaces the batch.', 'اضغط على الموضع للتبديل بين تاج وتخطيط زرعة وإلغاء. المثال بيستبدل المجموعة الحالية.')}</p>
    <div class="cs-actions">
      <label class="btn small">${t('Load STL / OBJ / PLY batch','افتح مجموعة STL / OBJ / PLY')}<input data-batch type="file" multiple accept=".stl,.obj,.ply" hidden></label>
      <button class="btn ghost small" data-demo>${t('Try 16 synthetic dies','جرّب ١٦ تحضير افتراضي')}</button>
    </div>
    <details style="margin:1rem 0">
      <summary>${t('Review a single arch scan','مراجعة مسح كامل في ملف واحد')}</summary>
      <p>${t('Load one triangular STL, OBJ or PLY mesh (ASCII or binary little-endian), up to 24 MiB / 400k triangles. A successful load replaces this batch. Use a practice mesh in mm only.','افتح ملف بأوجه مثلثة STL أو OBJ أو PLY بنظام ASCII أو binary little-endian بحد ٢٤ ميجابايت و٤٠٠ ألف مثلث. نجاح القراءة بيستبدل المجموعة الحالية. استخدم مسح تدريبي بالمليمتر فقط.')}</p>
      <label>${t('Arch scan','مسح الفك')} <input data-arch type="file" accept=".stl,.obj,.ply" style="max-width:100%"></label>
      <p data-info></p>
      <div data-assign hidden>
        <p>${t('Rotate the numbered parts below. Numbers identify disconnected mesh pieces only. Enter one FDI per piece in number order. Use a dash to skip gum, debris or other parts. Assign only isolated preparations.','لف الأجزاء المرقمة تحت. الأرقام تخص الأجزاء المنفصلة هندسيًا فقط. اكتب رقم FDI لكل جزء بالترتيب، واكتب شرطة لتخطي اللثة أو الشوائب أو أي جزء آخر. حدّد التحضيرات المنفصلة فقط.')}</p>
        <label>${t('FDI by part','رقم السن لكل جزء')} <input data-map dir="ltr" placeholder="11 12 - 14" autocomplete="off" maxlength="160" style="max-width:100%"></label>
        <button type="button" class="btn small" data-apply>${t('Preview assigned units','معاينة الوحدات المحددة')}</button>
      </div>
    </details>
    <details style="margin:1rem 0">
      <summary>${t('Opposing scan, shell and implant checks','مراجعة الفك المقابل والتيجان والزرعات')}</summary>
      <p>${t('Load a bite-registered opposing mesh in the same mm frame as your shell previews. +Y must point from working arch to opposing arch. Use one working arch at a time. Maximum 24 MiB / 400k triangles.','افتح مسح الفك المقابل بعد تسجيل العضة بنفس إحداثيات التيجان بالمليمتر. الاتجاه ‎+Y من فك العمل للمقابل. اشتغل على فك واحد كل مرة. الحد ٢٤ ميجابايت و٤٠٠ ألف مثلث.')}</p>
      <label>${t('Opposing STL / OBJ / PLY','الفك المقابل STL / OBJ / PLY')} <input data-opponent type="file" accept=".stl,.obj,.ply" style="max-width:100%"></label>
      <button type="button" class="btn ghost small" data-forget>${t('Clear opposing scan','مسح الفك المقابل')}</button>
      <p data-opp-info aria-live="polite"></p>
      <p>${t('Static vertical separation is sampled every 0.25 mm. Negative values flag possible overlap. Partial coverage, alignment errors and bite motion can hide contacts. Paired vertex offsets do not establish minimum wall thickness.','الفصل الرأسي ثابت على شبكة ٠٫٢٥ مم. القيمة السالبة تشير لتداخل محتمل. نقص التغطية وأخطاء المحاذاة وحركة العضة ممكن تخفي نقاط تماس. المسافة بين النقاط المتناظرة لا تثبت الحد الأدنى لسُمك التاج.')}</p>
      <h3>${t('Implant platform spacing and axis angle','المسافة بين منصات الزرعات وزاوية المحاور')}</h3>
      <p>${t('Mark implant sites ◇ above. Paste CAD measurements, one per line. Use platform center X Y Z in mm and outward direction vector dX dY dZ, in one frame. No interface or fit verification.','حدّد مواضع الزرعات ◇ فوق. الصق قياسات CAD، كل زرعة في سطر. استخدم مركز المنصة بالمليمتر ثم متجه المحور للخارج بنفس الإحداثيات. القياس لا يثبت توافق الوصلة أو الانطباق.')}</p>
      <label>FDI X Y Z dX dY dZ<textarea data-axes rows="3" maxlength="4096" dir="ltr" style="width:100%;box-sizing:border-box" placeholder="11 0 0 0 0 1 0&#10;12 8 0 0 0 1 0"></textarea></label>
      <div data-axis-results aria-live="polite"></div>
    </details>
    <p role="status"></p>
    <div data-view hidden>
      <div data-guided hidden>
        <h3>${t('Mark surface regions','تحديد مناطق على سطح الفك')}</h3>
        <p>${t('Choose FDI, tap near the center of a tooth, then repeat for each tooth. Rotate to verify depth. Each marker groups connected faces nearest to it within its 3D radius. Assumes mm. Regions may include gum or adjacent teeth. They are not margins or crown designs.','اختار رقم السن واضغط قرب مركزه وكرّر لكل سن. لف المسح للتأكد من العمق. كل علامة بتجمع أقرب أوجه متصلة في حدود نصف القطر ثلاثي الأبعاد بالمليمتر. المنطقة ممكن تشمل لثة أو أسنان مجاورة. ما تستخدمهاش كخط نهاية أو تصميم تاج.')}</p>
        <div class="cs-actions">
          <label>FDI <select data-seed>${order.map(f=>`<option value="${f}">${f}</option>`).join('')}</select></label>
          <label>${t('Radius (mm)','نصف القطر (مم)')} <input data-radius type="number" min="1" max="20" step="0.5" value="4" style="width:5rem"></label>
          <button type="button" class="btn ghost small" data-delete-seed>${t('Remove marker','إزالة العلامة')}</button>
        </div>
        <div data-regions aria-live="polite"></div>
      </div>
      <canvas width="780" height="400" style="width:100%;border-radius:14px" aria-label="${t('Rotating point preview','معاينة نقطية قابلة للدوران')}"></canvas>
      <label>${t('Rotate','تدوير')} <input type="range" min="-180" max="180" value="0"></label>
    </div>
    <div data-list style="line-height:1.8"></div>
    <p>${t('Independent practice shells only. Nominal gap 30 µm, wall 1.20 mm. Display assumes a common frame. Alignment, contacts, fit, occlusion and implant connections are unverified. No milling or patient use.', 'تيجان تدريبية منفصلة. الفراغ الاسمي ٣٠ ميكرون والسمك ١٫٢ مم. العرض بيفترض إحداثيات مشتركة. المحاذاة والتلامس والانطباق والإطباق ووصلات الزرعات غير متحقق منها. ممنوع التفريز أو الاستخدام على المرضى.')}</p>
    <button class="btn small" data-report disabled>${t('Download lab review • JSON','تنزيل تقرير مراجعة المعمل • JSON')}</button>`;
  const $ = selector => host.querySelector(selector);
  const sites = new Map();
  const status = $('[role=status]');
  const picker = $('[data-batch]');
  let batch = 0, arch = null;
  const fresh = () => ({state:'missing'});
  function reset() {
    ++batch; resetQA(); sites.clear(); arch=null; $('[data-guided]').hidden=true; $('[data-regions]').replaceChildren(); $('[data-info]').textContent=''; $('[data-assign]').hidden=true; $('[data-map]').value=''; picker.value=''; status.textContent=''; render();
  }
  function add(arch) {
    for (const f of arch) if (!sites.has(f)) sites.set(f,fresh());
    render();
  }
  $('[data-top]').onclick = () => add(order.slice(0,16));
  $('[data-bottom]').onclick = () => add(order.slice(16));
  for (const b of host.querySelectorAll('[data-fdi]')) b.onclick = () => {
    const f = b.dataset.fdi;
    if (!sites.has(f)) sites.set(f, fresh());
    else if (sites.get(f).state === 'implant') sites.delete(f);
    else sites.set(f,{state:'implant'});
    render();
  };

  // PLY mesh subset: scalar attributes and triangular face indices. Colors,
  // normals and other scalar fields are consumed but never retained.
  function parsePLY(buf){
    const bytes=new Uint8Array(buf), view=new DataView(buf);
    const decoder=new TextDecoder('utf-8',{fatal:true});
    let offset=0;
    function requireValid(ok){if(!ok)throw Error('Invalid PLY')}
    function line(){
      const end=bytes.indexOf(10,offset);
      requireValid(end>=0 && end<65536);
      const value=decoder.decode(bytes.subarray(offset,end)).trim();
      offset=end+1;
      return value;
    }
    requireValid(line()==='ply');
    const format=line();
    const ascii=format==='format ascii 1.0';
    requireValid(ascii || format==='format binary_little_endian 1.0');
    const types=new Map();
    for(const [names,read,width] of [
      ['char int8','Int8',1],['uchar uint8','Uint8',1],['short int16','Int16',2],
      ['ushort uint16','Uint16',2],['int int32','Int32',4],['uint uint32','Uint32',4],
      ['float float32','Float32',4],['double float64','Float64',8]
    ]) for(const name of names.split(' '))types.set(name,{read,width,integer:!read.startsWith('Float')});
    const groups=[];
    while(true){
      const row=line();
      if(row==='end_header')break;
      const [key,...words]=row.split(/\s+/);
      if(key==='comment'||key==='obj_info')continue;
      if(key==='element'){
        requireValid(words.length===2 && words[0]===['vertex','face'][groups.length] &&
          /^\d+$/.test(words[1]) && +words[1]>0 && +words[1]<=400000);
        groups.push({count:+words[1],props:[]});
        continue;
      }
      const group=groups.at(-1), name=words.at(-1);
      requireValid(group && key==='property' && group.props.length<32 && !group.props.some(p=>p.name===name));
      if(words[0]==='list'){
        const size=types.get(words[1]), type=types.get(words[2]);
        requireValid(groups.length===2 && words.length===4 && /^vertex_ind(?:ices|ex)$/.test(name) &&
          size?.integer && type?.integer && !group.props.some(p=>p.size));
        group.props.push({name,size,type});
      } else {
        const type=types.get(words[0]);
        requireValid(words.length===2 && type);
        group.props.push({name,type,axis:['x','y','z'].indexOf(name)});
      }
    }
    const [vertices,faces]=groups;
    requireValid(faces?.props.some(p=>p.size) && ['x','y','z'].every(a=>vertices.props.some(p=>p.name===a)));
    const tokens=ascii?decoder.decode(bytes.subarray(offset)).matchAll(/\S+/g):null;
    function read(type){
      let value;
      if(ascii){
        const word=tokens.next().value?.[0];
        requireValid(word && word.length<64 && (type.integer?/^[+-]?\d+$/:/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i).test(word));
        value=Number(word);
        if(type.integer){
          const max=2**(8*type.width), min=type.read.startsWith('U')?0:-max/2;
          requireValid(value>=min && value<min+max);
        }
      } else {
        value=view['get'+type.read](offset,true);
        offset+=type.width;
      }
      requireValid(Number.isFinite(value));
      return value;
    }
    const pos=new Float32Array(vertices.count*3), idx=new Uint32Array(faces.count*3);
    for(let i=0;i<vertices.count;i++)for(const p of vertices.props){
      const value=read(p.type);
      if(p.axis>=0){requireValid(Math.abs(value)<1e6);pos[i*3+p.axis]=value}
    }
    for(let i=0;i<faces.count;i++)for(const p of faces.props){
      if(!p.size){read(p.type);continue}
      requireValid(read(p.size)===3);
      for(let a=0;a<3;a++){
        const v=read(p.type);
        requireValid(v>=0 && v<vertices.count);
        idx[3*i+a]=v;
      }
      const a=3*idx[3*i],b=3*idx[3*i+1],c=3*idx[3*i+2];
      const u=pos[b]-pos[a],v=pos[b+1]-pos[a+1],w=pos[b+2]-pos[a+2];
      const x=pos[c]-pos[a],y=pos[c+1]-pos[a+1],z=pos[c+2]-pos[a+2];
      if(!(Math.hypot(v*z-w*y,w*x-u*z,u*y-v*x)>0))throw Error('Invalid triangle');
    }
    requireValid(ascii?tokens.next().done:offset===buf.byteLength);
    return {pos,idx};
  }
  function decodeMesh(file,buf){
    if(/\.ply$/i.test(file.name))return parsePLY(buf);
    if(/\.obj$/i.test(file.name))return studio.parseOBJ(new TextDecoder('utf-8',{fatal:true}).decode(buf));
    if(/\.stl$/i.test(file.name))return studio.parseSTL(buf,true);
    throw Error('Invalid extension');
  }


  // The scan is kept separate from restoration geometry. Regions are grown
  // only through the original faces. No cuts or artificial margins are made.
  function regionMesh({pos,idx}){
    const centers=new Float32Array(idx.length), areas=new Float64Array(idx.length/3);
    const heads=new Int32Array(pos.length/3).fill(-1), next=new Int32Array(idx.length);
    for(let i=0;i<idx.length;i+=3){
      const a=idx[i]*3,b=idx[i+1]*3,c=idx[i+2]*3;
      for(let k=0;k<3;k++){
        centers[i+k]=(pos[a+k]+pos[b+k]+pos[c+k])/3;
        const v=idx[i+k];
        next[i+k]=heads[v];heads[v]=i+k;
      }
      const u=pos[b]-pos[a],v=pos[b+1]-pos[a+1],w=pos[b+2]-pos[a+2];
      const x=pos[c]-pos[a],y=pos[c+1]-pos[a+1],z=pos[c+2]-pos[a+2];
      areas[i/3]=Math.hypot(v*z-w*y,w*x-u*z,u*y-v*x)/2;
      if(!(areas[i/3]>0))throw Error('Invalid triangle');
    }
    return {idx,heads,next,areas,centers,seeds:new Map(),regions:[]};
  }
  function updateRegions(){
    const {centers,areas,seeds,idx,heads,next}=arch.guided;
    const seedsList=[...seeds.values()];
    const owner=new Int8Array(areas.length).fill(-1), queue=new Int32Array(areas.length);
    // Compare true 3D distances even when two surfaces overlap in projection.
    for(let i=0;i<centers.length;i+=3){
      let best=Infinity;
      for(let k=0;k<seedsList.length;k++){
        const {point,radius}=seedsList[k];
        const d=(centers[i]-point[0])**2+(centers[i+1]-point[1])**2+(centers[i+2]-point[2])**2;
        if(d<=radius*radius && d<best){owner[i/3]=k;best=d}
      }
    }
    const list=$('[data-regions]');list.replaceChildren();
    const visited=new Int8Array(heads.length).fill(-1);
    arch.guided.regions=seedsList.map(({fdi,radius,face,point},k)=>{
      // Retain only the seed-connected portion of its clipped Voronoi cell.
      let end=1,area=0;
      queue[0]=face;owner[face]=-1;
      for(let j=0;j<end;j++){
        const f=queue[j];area+=areas[f];
        for(let axis=0;axis<3;axis++){
          const vertex=idx[3*f+axis];
          if(visited[vertex]===k)continue;
          visited[vertex]=k;
          for(let p=heads[vertex];p!==-1;p=next[p]){
            const adjacent=Math.floor(p/3);
            if(owner[adjacent]===k){owner[adjacent]=-1;queue[end++]=adjacent}
          }
        }
      }
      const points=[];
      for(let j=0;j<end;j+=Math.ceil(end/1400)){
        const i=3*queue[j];points.push([centers[i],centers[i+1],centers[i+2]]);
      }
      const meta={fdi,radius_mm:radius,faces:end,surface_mm2:+area.toFixed(3)};
      const line=document.createElement('div');
      line.textContent='FDI '+fdi+' · '+radius+' mm · '+end+t(' faces',' وجه')+' · '+meta.surface_mm2+' mm²';
      list.append(line);
      return {point,points,meta};
    });
    draw();
  }
  const canvas=$('canvas');
  $('[data-delete-seed]').onclick=()=>{
    if(!arch?.guided)return;
    arch.guided.seeds.delete($('[data-seed]').value);
    status.textContent='';updateRegions();
  };
  $('[data-radius]').onchange=()=>{
    const site=arch?.guided?.seeds.get($('[data-seed]').value);
    if(!site)return;
    const radius=Number($('[data-radius]').value);
    if(radius>=1 && radius<=20){site.radius=radius;updateRegions()}
  };
  $('[data-seed]').onchange=()=>{
    const site=arch?.guided?.seeds.get($('[data-seed]').value);
    if(site)$('[data-radius]').value=String(site.radius);
  };
  canvas.onclick=event=>{
    const guided=arch?.guided;
    if(!guided?.projection || archPicker.disabled)return;
    const fdi=$('[data-seed]').value,radius=Number($('[data-radius]').value);
    if(!order.includes(fdi) || !(radius>=1 && radius<=20)){
      status.textContent=t('Choose an FDI and a radius of 1–20 mm.','اختار رقم السن ونصف قطر من ١ إلى ٢٠ مم.');return;
    }
    const rect=canvas.getBoundingClientRect();
    const mouseX=(event.clientX-rect.left)*canvas.width/rect.width;
    const mouseY=(event.clientY-rect.top)*canvas.height/rect.height;
    const {centers,seeds,projection:{scale,cx,cy,cos,sin}}=guided;
    let face=-1,best=Infinity,front=-Infinity;
    for(let i=0;i<centers.length;i+=3){
      const x=centers[i],y=centers[i+1],z=centers[i+2];
      const dx=390+scale*(x-cx)-mouseX,dy=200+scale*(z*cos-y*sin-cy)-mouseY;
      const distance=dx*dx+dy*dy,depth=y*cos+z*sin;
      if(distance<=20**2 && (distance<best || (distance===best && depth>front))){
        face=i/3;best=distance;front=depth;
      }
    }
    if(face<0 || [...seeds.values()].some(s=>s.fdi!==fdi && s.face===face)){
      status.textContent=t('Select a different point on the mesh.','اختار نقطة تانية على سطح المسح.');return;
    }
    const point=Array.from(centers.slice(3*face,3*face+3));
    if([...seeds.values()].some(s=>s.fdi!==fdi && s.point.every((x,k)=>x===point[k])))return;
    seeds.set(fdi,{fdi,face,point,radius});
    status.textContent=t('Rotate to check the marker. Click again to reposition.','لف المسح عشان تتأكد من العلامة. اضغط تاني لتغيير مكانها.');
    updateRegions();
  };
  function samplePart(pos,idx,limit){
    const lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x),points=[];
    const step=Math.max(1,Math.ceil(idx.length/limit));
    for(let i=0;i<idx.length;i++){
      const offset=idx[i]*3;
      for(let axis=0;axis<3;axis++){
        const v=pos[offset+axis];
        lo[axis]=Math.min(lo[axis],v);hi[axis]=Math.max(hi[axis],v);
      }
      if(i%step===0)points.push([pos[offset],pos[offset+1],pos[offset+2]]);
    }
    const extent=hi.map((x,i)=>+(x-lo[i]).toFixed(2));
    if(!extent.every(x=>Number.isFinite(x) && x<1000))throw Error();
    return {points,center:lo.map((x,i)=>(x+hi[i])/2),extent,state:'part'};
  }
  const archPicker=$('[data-arch]');
  archPicker.onchange=async()=>{
    const file=archPicker.files[0];archPicker.value='';
    if(!file)return;
    if(file.size>24*1024*1024){status.textContent=t('Arch file exceeds 24 MiB.','الملف أكبر من ٢٤ ميجابايت.');return}
    const token=++batch;
    host.querySelectorAll('button:not([data-reset]),input').forEach(b=>b.disabled=true);
    status.textContent=t('Reading scan…','جاري قراءة المسح…');
    try {
      const buf=await file.arrayBuffer();
      if(token!==batch)return;
      const raw=decodeMesh(file,buf);
      if(raw.idx.length>1200000 || raw.pos.length>3600000)throw Error();
      const mesh=studio.weld(raw.pos,raw.idx,raw.pos instanceof Float64Array ? 0 : 0.001);
      const whole=samplePart(mesh.pos,mesh.idx,20000);
      const parts=studio.components(mesh.pos,mesh.idx);
      const count=parts.length,assignable=count>1 && count<=48;
      const preview=assignable?parts.map(idx=>samplePart(mesh.pos,idx,1500)):[whole];
      const guided=count===1?regionMesh(mesh):null;
      resetQA();sites.clear();
      $('[data-guided]').hidden=!guided;
      $('[data-regions]').replaceChildren();
      arch={count,guided,assignable,preview,triangles:mesh.idx.length/3,extent:whole.extent,
        pos:assignable?mesh.pos:null,parts:assignable?parts:null};
      $('[data-info]').textContent=count+t(' parts • ',' جزء • ')+whole.extent.join(' × ')+' mm';
      $('[data-map]').value='';
      $('[data-assign]').hidden=!assignable;
      status.textContent=guided?t('Mark regions below or overlay isolated FDI files in the same frame.','حدد المناطق تحت أو ضيف ملفات أسنان منفصلة بنفس الإحداثيات.'):assignable?t('Check piece numbers before assigning FDI positions.','راجع أرقام الأجزاء قبل ربطها بأرقام الأسنان.'):
        t('Scan preview only. For a continuous scan or more than 48 parts, load separate FDI files in the same frame.','معاينة المسح فقط. لو المسح متصل أو فيه أكتر من ٤٨ جزء، أضف ملفات الأسنان المنفصلة بنفس الإحداثيات.');
    } catch(err){
      if(token===batch)status.textContent=err.message==='Invalid triangle'?reasons.degenerate:
        t('Check format, size, coordinates and triangular faces. Batch unchanged.','راجع الصيغة والحجم والإحداثيات والأوجه المثلثة. مفيش تغيير في المجموعة.');
    } finally {
      if(token===batch){unlock();render()}
    }
  };
  $('[data-apply]').onclick=async()=>{
    if(!arch?.assignable || arch.assigned)return;
    const ids=$('[data-map]').value.trim().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).split(/[\s,،]+/);
    const used=ids.filter(id=>id!=='-');
    if(ids.length!==arch.count || !used.length || new Set(used).size!==used.length ||
       used.some(f=>!order.includes(f) || (sites.has(f)&&sites.get(f).state!=='missing'))){
      status.textContent=t('Use one unused FDI number or dash per part. Keep existing units and implants separate.','استخدم رقم سن غير مستخدم أو شرطة لكل جزء. استبعد الوحدات والزرعات المحجوزة.');return;
    }
    const token=++batch;
    host.querySelectorAll('button:not([data-reset]),input').forEach(b=>b.disabled=true);
    try {
      for(const [i,f] of ids.entries()){
        if(f==='-')continue;
        status.textContent='FDI '+f;
        await new Promise(r=>setTimeout(r,0));
        if(token!==batch)return;
        let unit;
        try {
          const idx=arch.parts[i];
          unit=idx.length>300000?{state:'large'}:shell(studio.compact({pos:arch.pos,idx}),f,false);
        } catch {unit={state:'invalid'}}
        sites.set(f,{...unit,part:i+1});
      }
      arch.assigned=true;arch.parts=null;arch.pos=null;
      $('[data-assign]').hidden=true;
      status.textContent=t('Review the mapped units below. Reload the scan to remap.','راجع الوحدات تحت. افتح المسح من جديد لتعديل التوزيع.');
    } finally {
      if(token===batch){unlock();render()}
    }
  };

  // Grid intersections on the actual triangle planes. Working +Y faces the
  // opposing arch. Compare upper and lower envelopes only in shared XZ cells.
  const step=0.25;
  const mm=n=>+n.toFixed(4);
  function envelope(pos,idx,center,upper){
    let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;
    for(const v of idx){
      const x=pos[v*3]+center[0],z=pos[v*3+2]+center[2];
      x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z);
    }
    if(![x0,x1,z0,z1].every(v=>Number.isFinite(v)&&Math.abs(v)<1e6) || x1-x0>250 || z1-z0>250)throw Error();
    x0=Math.ceil(x0/step);z0=Math.ceil(z0/step);
    const w=Math.floor(x1/step)-x0+1,h=Math.floor(z1/step)-z0+1;
    const grid=new Float64Array(w*h).fill(upper?-Infinity:Infinity);
    let budget=30000000;
    for(let i=0;i<idx.length;i+=3){
      const a=3*idx[i],b=3*idx[i+1],c=3*idx[i+2];
      const ax=(pos[a]+center[0])/step,az=(pos[a+2]+center[2])/step;
      const bx=(pos[b]+center[0])/step,bz=(pos[b+2]+center[2])/step;
      const cx=(pos[c]+center[0])/step,cz=(pos[c+2]+center[2])/step;
      const det=(bx-ax)*(cz-az)-(bz-az)*(cx-ax);
      if(Math.abs(det)<1e-12)continue;
      const minX=Math.ceil(Math.min(ax,bx,cx)),maxX=Math.floor(Math.max(ax,bx,cx));
      const minZ=Math.ceil(Math.min(az,bz,cz)),maxZ=Math.floor(Math.max(az,bz,cz));
      for(let z=minZ;z<=maxZ;z++)for(let x=minX;x<=maxX;x++){
        if(--budget<0)throw Error();
        const u=((x-ax)*(cz-az)-(z-az)*(cx-ax))/det;
        const v=((z-az)*(bx-ax)-(x-ax)*(bz-az))/det;
        if(u< -1e-9 || v< -1e-9 || u+v>1+1e-9)continue;
        const y=pos[a+1]*(1-u-v)+pos[b+1]*u+pos[c+1]*v+center[1];
        const j=(z-z0)*w+x-x0;
        grid[j]=upper?Math.max(grid[j],y):Math.min(grid[j],y);
      }
    }
    return {grid,w,h,x0,z0};
  }
  let opposite=null,readNumber=0;
  const opponent=$('[data-opponent]');
  function forgetOpponent(){
    readNumber++;opposite=null;opponent.value='';$('[data-opp-info]').textContent='';
  }
  $('[data-forget]').onclick=()=>{forgetOpponent();render()};
  opponent.onchange=async()=>{
    const file=opponent.files[0];
    if(!file)return;
    forgetOpponent();render();
    const token=readNumber;
    try {
      if(file.size>24*1024*1024)throw Error();
      const buf=await file.arrayBuffer();
      if(token!==readNumber)return;
      const {pos,idx}=decodeMesh(file,buf);
      if(idx.length>1200000 || !pos.every(Number.isFinite))throw Error();
      const surface=envelope(pos,idx,[0,0,0],false);
      if(!surface.grid.some(Number.isFinite))throw Error();
      opposite=surface;
      $('[data-opp-info]').textContent=t('Opposing scan loaded • alignment unverified','تم تحميل الفك المقابل • راجع المحاذاة');
    } catch {
      if(token!==readNumber)return;
      $('[data-opp-info]').textContent=t('Cannot project. Check mesh, scale, +Y and size.','راجع المجسم والمقياس والاتجاه ‎+Y وحجم الملف.');
    }
    render();
  };
  function compareBite(surface){
    if(!opposite)return {status:'missing'};
    if(!surface)return {status:'unavailable'};
    let minimum=Infinity,covered=0,total=0,overlap=0;
    for(let j=0;j<surface.grid.length;j++){
      if(!Number.isFinite(surface.grid[j]))continue;
      total++;
      const x=j%surface.w+surface.x0-opposite.x0;
      const z=Math.floor(j/surface.w)+surface.z0-opposite.z0;
      if(x<0||x>=opposite.w||z<0||z>=opposite.h)continue;
      const delta=opposite.grid[z*opposite.w+x]-surface.grid[j];
      if(!Number.isFinite(delta))continue;
      minimum=Math.min(minimum,delta);covered++;
      if(delta<0)overlap++;
    }
    if(!covered)return {status:'no_coverage'};
    return {status:overlap?'projected_overlap':'sampled',grid_mm:step,min_gap_mm:mm(minimum),
      overlap_samples:overlap,covered_samples:covered,coverage_pct:mm(100*covered/total)};
  }
  function inspectShell(c,center){
    let separation=Infinity;
    for(let i=0;i<c.outer.length;i+=3){
      separation=Math.min(separation,Math.hypot(c.outer[i]-c.inner[i],c.outer[i+1]-c.inner[i+1],c.outer[i+2]-c.inner[i+2]));
    }
    let surface=null;
    try {surface=envelope(c.pos,c.idx,center,true)}catch{/* preview remains usable */}
    return {surface,mesh_check:{manifold:c.manifold,margin_length_mm:mm(c.margin),
      min_paired_offset_mm:mm(separation),triangles:c.idx.length/3}};
  }
  const axisInput=$('[data-axes]');
  function resetQA(){forgetOpponent();axisInput.value=''}
  function axes(){
    const rows=axisInput.value.trim();
    if(!rows)return {state:'missing'};
    const items=[];
    for(const line of rows.split(/\r?\n/)){
      const [fdi,...values]=line.trim().split(/[\s,]+/);
      if(!order.includes(fdi)||sites.get(fdi)?.state!=='implant'||items.some(a=>a.fdi===fdi)||
         values.length!==6 || !values.every(v=>/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v) && Math.abs(+v)<1e6))return {state:'invalid'};
      const nums=values.map(Number),dir=nums.slice(3),norm=Math.hypot(...dir);
      if(norm<1e-9)return {state:'invalid'};
      items.push({fdi,base:nums.slice(0,3),dir:dir.map(v=>v/norm)});
    }
    const pairs=[];
    for(const [i,a] of items.entries())for(const b of items.slice(i+1)){
      const dot=a.dir.reduce((n,v,k)=>n+v*b.dir[k],0);
      pairs.push({sites:[a.fdi,b.fdi],platform_spacing_mm:mm(Math.hypot(...a.base.map((x,k)=>x-b.base[k]))),
        angle_deg:mm(Math.acos(Math.max(-1,Math.min(1,dot)))*180/Math.PI)});
    }
    return {state:pairs.length?'measured':'need_pair',pairs};
  }
  function showAxes(){
    const result=axes(),out=$('[data-axis-results]');
    out.replaceChildren();
    if(result.state==='invalid')out.textContent=t('Check selected implant positions, unique FDI, coordinates and nonzero directions.','راجع مواضع الزرعات والأرقام غير المكررة والإحداثيات واتجاه المحور غير الصفري.');
    if(result.state==='need_pair')out.textContent=t('Add a second implant for comparison.','أضف زرعة تانية للمقارنة.');
    for(const pair of result.pairs||[]){
      const row=document.createElement('div');
      row.textContent=pair.sites.join(' ↔ ')+' · '+pair.platform_spacing_mm+' mm · '+pair.angle_deg+'°';
      out.append(row);
    }
  }
  axisInput.oninput=showAxes;
  function shell(raw, f, synthetic) {
    if(raw.idx.length > 300000) return {state:'large'};
    const mesh = studio.weld(raw.pos,raw.idx,raw.pos instanceof Float64Array ? 0 : 0.001);
    if (studio.components(mesh.pos,mesh.idx).length !== 1) throw Error();
    const lo=[Infinity,Infinity,Infinity], hi=lo.map(x=>-x);
    mesh.pos.forEach((x,i)=>{const a=i%3;lo[a]=Math.min(lo[a],x);hi[a]=Math.max(hi[a],x)});
    const center=lo.map((x,i)=>(x+hi[i])/2);
    if (!lo.every((x,i)=>hi[i]-x>0.01 && hi[i]-x<40)) throw Error();
    const kind=f[1]<=3?'anterior':f[1]<=5?'premolar':'molar';
    if (!studio.openBoundaryCount(mesh.idx)) {
      const topology=studio.solidTopology(mesh.pos,mesh.idx);
      if (topology.overShared || topology.splitVertices || topology.reversed || topology.openFans || topology.bigFans) throw Error();
      const points=[];
      for(let j=0;j<mesh.pos.length;j+=3*Math.ceil(mesh.pos.length/3000))points.push(Array.from(mesh.pos.slice(j,j+3)));
      return {state:'scan_only',synthetic,points,center};
    }
    if(mesh.pos instanceof Float64Array){
      const reduced=studio.weld(raw.pos,raw.idx);
      if(reduced.pos.length!==mesh.pos.length){
        const points=[];
        for(let j=0;j<mesh.pos.length;j+=3*Math.ceil(mesh.pos.length/3000))points.push(Array.from(mesh.pos.slice(j,j+3)));
        return {state:'precision_review',synthetic,points,center};
      }
    }
    const {crown:c}=studio.designFromScan(mesh,0.03,1.2,kind);
    if(!c.manifold || c.loops.length!==1 || !(c.crownVolume>0.001 && c.area>0.001) ||
       !Number.isFinite(c.crownVolume) || !c.outer.every(Number.isFinite)) throw Error();
    const points=[];
    const stride=3*Math.max(1,Math.ceil(c.outer.length/3000));
    for(let i=0;i<c.outer.length;i+=stride) points.push(center.map((x,j)=>x+c.outer[i+j]));
    return {state:'preview',...inspectShell(c,center),kind,synthetic,volume_mm3:+c.crownVolume.toFixed(2),points,center};
  }
  function demo(i) {
    const raw=studio.exampleScan();
    const die=studio.compact(studio.splitPrep(raw.pos,raw.idx).prep);
    const theta=(i-7.5)*0.21;
    die.pos.forEach((v,j)=>{if(j%3!==1)die.pos[j]=v+68*(j%3?Math.cos(theta):Math.sin(theta))});
    return die;
  }
  async function run(files) {
    const synthetic=!files;
    const entries=synthetic?order.slice(0,16).map(f=>[f,null]):files.map(file=>[file.name.match(/^([1-4][1-8])\.(?:stl|obj|ply)$/i)?.[1],file]);
    if(!entries.length) return;
    if(entries.some(([f])=>!f)||new Set(entries.map(([f])=>f)).size!==entries.length){
      status.textContent=t('Use unique FDI file names, e.g. 11.stl and 12.obj. Nothing changed.','استخدم أرقام أسنان مختلفة مثل 11.stl و12.obj. المجموعة لم تتغير.');return;
    }
    if(!window.crownStudio || !studio){status.textContent=t('Reload the geometry engine and retry.','أعد تحميل محرك التصميم وجرب تاني.');return}
    if(!synthetic && [...sites.values()].some(s=>s.synthetic)){status.textContent=t("Clear the example first.","امسح المثال الأول.");return}
    if(synthetic) reset();
    const token=++batch;
    host.querySelectorAll('button:not([data-reset]),input').forEach(b=>b.disabled=true);
    try {
      for(const [i,[f,file]] of entries.entries()) {
        status.textContent=(i+1)+' / '+entries.length;
        await new Promise(r=>setTimeout(r,0));
        if(token!==batch) return;
        if(sites.get(f)?.state==='implant') continue;
        if(file && file.size>12*1024*1024){sites.set(f,{state:'large'});continue}
        try {
          const buf=file?await file.arrayBuffer():null;
          if(token!==batch)return;
          const raw=synthetic?demo(i):decodeMesh(file,buf);
          sites.set(f,shell(raw,f,synthetic));
        } catch(err) {if(token===batch)sites.set(f,{state:err.message==='Invalid triangle'?'degenerate':'invalid'})}
      }
      status.textContent=synthetic?t('Synthetic example','مثال افتراضي'):t('Review each position below. Implant sites are planning only.','راجع كل موضع تحت. مواضع الزرعات للتخطيط فقط.');
    } finally {
      if(token===batch){unlock();render()}
    }
  }
  function unlock(){host.querySelectorAll('button,input').forEach(b=>b.disabled=false)}
  $('[data-reset]').onclick=()=>{unlock();reset()};
  $('[data-demo]').onclick=()=>run(null);
  picker.onchange=()=>{const files=Array.from(picker.files);picker.value='';run(files)};
  function draw(){
    const units=[...sites].filter(([,s])=>s.points);
    if(arch) units.unshift(...arch.preview.map((item,i)=>[String(i+1),item]));
    $('[data-view]').hidden=!units.length;
    if(!units.length)return;
    const ctx=$('canvas').getContext('2d');
    const angle=$('[type=range]').value*Math.PI/180;
    const project=([x,y,z])=>[x,z*Math.cos(angle)-y*Math.sin(angle)];
    let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
    for(const [,s] of units) for(const p of s.points){
      const [x,y]=project(p);left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
    const scale=Math.min(710/Math.max(right-left,1),330/Math.max(bottom-top,1));
    function xy(p){const [x,y]=project(p);return [390+scale*(x-(left+right)/2),200+scale*(y-(top+bottom)/2)]}
    ctx.fillStyle='#102d31';ctx.fillRect(0,0,780,400);
    for(const [f,s] of units){
      ctx.fillStyle=s.state==='part'?(f%2?'#658495':'#8a839c'):s.state==='scan_only'?'#aebdd4':f%2?'#78d5bc':'#e8c986';
      for(const p of s.points)ctx.fillRect(...xy(p),2,2);
    }
    if(arch?.guided){
      arch.guided.projection={scale,cx:(left+right)/2,cy:(top+bottom)/2,cos:Math.cos(angle),sin:Math.sin(angle)};
      for(const {points,meta} of arch.guided.regions){
        ctx.fillStyle='hsl('+((order.indexOf(meta.fdi)*137+30)%360)+' 75% 68%)';
        for(const p of points)ctx.fillRect(...xy(p),3,3);
      }
    }
    ctx.textAlign='center';ctx.font='bold 19px sans-serif';
    for(const [f,s] of units){
      if(s.state==='part' && (!arch.assignable || arch.assigned))continue;
      const [x,y]=xy(s.center);ctx.fillStyle='#102d31';ctx.fillRect(x-14,y-12,28,24);
      ctx.fillStyle='white';ctx.fillText(f,x,y+7);
    }
    if(arch?.guided)for(const {point,meta} of arch.guided.regions){
      const [x,y]=xy(point);ctx.fillStyle='#ffde75';ctx.fillRect(x-16,y-13,32,26);
      ctx.fillStyle='#102d31';ctx.fillText(meta.fdi,x,y+7);
    }
  }
  $('[type=range]').oninput=draw;
  function render(){
    showAxes();
    const list=$('[data-list]');list.replaceChildren();
    for(const s of sites.values()) if(s.center) {
      s.sharedOriginWarning=[...sites.values()].some(other=>other!==s && other.center &&
        Math.hypot(...s.center.map((x,j)=>x-other.center[j]))<0.1);
    }
    for(const b of host.querySelectorAll('[data-fdi]')){
      const f=b.dataset.fdi,s=sites.get(f);
      b.setAttribute('aria-pressed',String(!!s));
      b.style.background=!s?'transparent':s.state==='implant'?'#855213':'#145849';
      b.style.color=s?'white':'inherit';
      b.textContent=f+(s?.state==='implant'?' ◇':'');
      if(!s)continue;
      const line=document.createElement('div');
      line.textContent='FDI '+f+(s.part?' · #'+s.part:'')+' · '+reasons[s.state]+(s.state==='preview'?' · '+s.volume_mm3+' mm³':'')+
        (s.sharedOriginWarning?' · '+t('Overlapping centers. Check registration.','المراكز متطابقة تقريبًا. راجع المحاذاة.'):'');
      if(s.mesh_check){
        s.bite=compareBite(s.surface);
        line.textContent+=t(' · Min paired offset ',' · أقل إزاحة متناظرة ')+s.mesh_check.min_paired_offset_mm+' mm';
        if(opposite)line.textContent+=s.bite.covered_samples?
          t(' · Min vertical gap ',' · أقل فراغ رأسي ')+s.bite.min_gap_mm+' mm · '+s.bite.coverage_pct+'%'+
          (s.bite.overlap_samples?t(' • Possible overlap',' • تداخل محتمل'):''):
          t(' • No shared samples',' • مفيش عينات مشتركة');
      }
      list.append(line);
    }
    $('[data-report]').disabled=!sites.size && !arch;
    draw();
  }
  $('[data-report]').onclick=()=>{
    const units=order.filter(f=>sites.has(f)).map(fdi=>{
      const {points,center,surface,...details}=sites.get(fdi);
      return {fdi,...details};
    });
    const report={scope:'Practice review only. No patient use or milling.',manufacturing:false,implant_geometry:axes(),
      reviewOnly:'Offsets are sampled paired distances. Static vertical gap assumes registered opposing arch, not dynamic clearance.',
      ...(arch?{scan:{component_count:arch.count,triangles:arch.triangles,extent_mm:arch.extent,assignment:'manual only',
        ...(arch.guided?{method:'Connected nearest face-centroid regions within 3D seed radii. Not preparation margins.',regions:arch.guided.regions.map(r=>r.meta)}:{})}}:{}),
      checksPending:['registration','margin','contacts','fit','occlusion','implant interface'],gap_um:30,wall_mm:1.2,units};
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
    a.download='dentaloop-practice-review.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
  render();
})();
