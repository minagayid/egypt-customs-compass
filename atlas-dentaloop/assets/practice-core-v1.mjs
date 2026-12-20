// DentaLoop synthetic practice geometry. Not a clinical or CAD/CAM engine.
const CASES = Object.freeze({
  'crown-compact': [[0,0,3.4,3.1,5.2]],
  'crown-wide': [[0,0,4.5,3.9,6.8]],
  'bridge': [[-8.1,.25,3.7,3.4,5.7],[8.3,-.55,4.35,3.6,6.35]],
});
const SIDES = 32;

function ring(x,y,rx,ry,z,phase=0,profile=0) {
  return Array.from({length:SIDES},(_,j)=>{
    const a=j*2*Math.PI/SIDES;
    const wiggle=1+profile*(.6*Math.cos(3*a+phase)+.4*Math.sin(5*a-phase));
    return [x+rx*Math.cos(a)*wiggle,y+ry*Math.sin(a)*wiggle,z];
  });
}
function join(lower,upper) {
  return lower.flatMap((v,i)=>{
    const j=(i+1)%SIDES;
    return [[v,lower[j],upper[j]],[v,upper[j],upper[i]]];
  });
}
function fan(points,center,reverse=false){
  return points.map((p,i)=>{
    const j=(i+1)%SIDES;
    return reverse?[center,points[j],p]:[center,p,points[j]];
  });
}
function prep(x,y,rx,ry,h){
  const a=ring(x,y,rx,ry,0,0,.10);
  const b=ring(x,y,.93*rx,.93*ry,.68,0,.09);
  const c=ring(x,y,.70*rx,.76*ry,h*.85,0,.07);
  const d=ring(x,y,.54*rx,.61*ry,h,.13,.04);
  return [...fan(a,[x,y,0],true),...join(a,b),...join(b,c),...join(c,d),...fan(d,[x,y,h])];
}
function asSTL(id){
  if(!Object.hasOwn(CASES,id))throw new Error('case');
  const triangles=CASES[id].flatMap(p=>prep(...p));
  const bytes=new Uint8Array(84+50*triangles.length), v=new DataView(bytes.buffer);
  bytes.set(new TextEncoder().encode('DentaLoop fixture v1: '+id));
  v.setUint32(80,triangles.length,true);
  triangles.forEach((t,i)=>t.flat().forEach((x,j)=>v.setFloat32(96+50*i+4*j,x,true)));
  return bytes;
}
const caseIds=Object.freeze(Object.keys(CASES));
const fixtures=Object.freeze(Object.fromEntries(caseIds.map(id=>[id,asSTL(id)])));
export const inputLimit=Math.max(...caseIds.map(id=>fixtures[id].byteLength));
export const practiceCases=caseIds;
export function practiceInput(id){
  if(!Object.hasOwn(fixtures,id))throw new Error('case');
  return fixtures[id].slice();
}
export function identifyPractice(buffer){
  if(!(buffer instanceof ArrayBuffer) || buffer.byteLength<84 || buffer.byteLength>inputLimit)return null;
  const b=new Uint8Array(buffer);
  return caseIds.find(id=>{const f=fixtures[id];return b.length===f.length&&b.every((n,i)=>n===f[i]);})||null;
}
function bounds(triangles){
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  triangles.forEach(t=>t.forEach(v=>v.forEach((x,i)=>{min[i]=Math.min(min[i],x);max[i]=Math.max(max[i],x);})));
  if(!triangles.length)throw new Error('empty');
  return {min,max,size:max.map((x,i)=>x-min[i])};
}
function decode(b){
  const v=new DataView(b),n=v.getUint32(80,true);
  if(n<1||84+n*50!==b.byteLength)throw new Error('structure');
  const triangles=Array.from({length:n},(_,i)=>Array.from({length:3},(_,j)=>
    Array.from({length:3},(_,k)=>v.getFloat32(96+50*i+12*j+4*k,true))));
  if(!triangles.every(t=>t.every(p=>p.every(Number.isFinite))))throw new Error('coordinate');
  return triangles;
}
function components(t){
  const parents=t.map((_,i)=>i),seen=new Map(),edges=new Map();
  function root(i){while(i!==parents[i]){parents[i]=parents[parents[i]];i=parents[i];}return i;}
  t.forEach((face,i)=>{
    const keys=face.map(p=>p.join(','));
    keys.forEach(k=>{
      if(seen.has(k))parents[root(i)]=root(seen.get(k));
      else seen.set(k,i);
    });
    keys.forEach((k,i)=>{const l=keys[(i+1)%3],e=k<l?k+'|'+l:l+'|'+k;edges.set(e,(edges.get(e)||0)+1);});
  });
  const groups=new Map();
  t.forEach((f,i)=>{const k=root(i);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(f);});
  return {parts:[...groups.values()].map(bounds).sort((a,b)=>a.min[0]-b.min[0]),
    unpaired:[...edges.values()].filter(n=>n!==2).length};
}
function envelope(x,y,rx,ry,lo,hi){
  const a=ring(x,y,rx*.86,ry*.9,lo,0,.06),b=ring(x,y,rx,ry,lo+(hi-lo)*.35,0,.08);
  const c=ring(x,y,rx*.87,ry*.87,hi-(hi-lo)*.13,0,.08),d=ring(x,y,rx*.62,ry*.66,hi,0,.06);
  // An intentionally open sculptural preview, not an interior/cement-space surface.
  return [...join(a,b),...join(b,c),...join(c,d),...fan(d,[x,y,hi])];
}
function cap(box,pad){
  const {min,max,size}=box;
  return envelope((max[0]+min[0])/2,(max[1]+min[1])/2,size[0]/2+pad,size[1]/2+pad,
    min[2]+.23*size[2],max[2]+pad);
}
export function solvePreview(buffer,kind,pad){
  const id=identifyPractice(buffer);
  if(!id)throw new Error('fixture');
  if(kind!=='crown'&&kind!=='bridge')throw new Error('mode');
  if(!Number.isFinite(pad)||pad<.5||pad>2)throw new Error('padding');
  const prepMesh=decode(buffer), {parts,unpaired}=components(prepMesh), inputBounds=bounds(prepMesh);
  if(unpaired)throw new Error('topology');
  let output=cap(parts[0],pad), span=null;
  if(kind==='bridge'){
    if(parts.length!==2)throw new Error('supports');
    const [a,b]=parts;span=b.min[0]-a.max[0];
    if(!(span>0))throw new Error('supports');
    const x=(b.min[0]+a.max[0])/2,y=(a.max[1]+a.min[1]+b.max[1]+b.min[1])/4;
    const hi=Math.max(a.max[2],b.max[2])+pad,lo=Math.min(a.max[2],b.max[2])*.51;
    output.push(...cap(b,pad),...envelope(x,y,span/2+pad*.8,(a.size[1]+b.size[1])/4+pad,lo,hi));
  }
  const previewBounds=bounds(output);
  return {id,kind,pad,parts:parts.length,triangles:prepMesh.length,unpaired,
    inputBounds,previewBounds,span,prepMesh,output};
}
