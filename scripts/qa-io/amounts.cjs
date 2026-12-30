const read=require('node:fs').readFileSync;
const harness=read('run.cjs','utf8').split('const samples=')[0];
const appOf=file=>new Function('require','process',harness+';return app;')(require,{argv:['','',file]});
for(const file of ['customs.js']){
 const app=appOf(''+file);
 let total=0,failed=0;
 for(const lang of ['en','ar','es','de','fr','ru','hi','zh-hans']){
  let {qa:q}=app(lang), nf=new Intl.NumberFormat(lang,{minimumFractionDigits:2,maximumFractionDigits:2});
  const cents=[0,1,99,100,99999,100000,100001,999999,1000000,99999999999,100000000000,100000000001];
  let state=977;
  for(let i=0;i<2500;i++){state=state*16807%2147483647;cents.push(Math.round(state/2147483647*1e11))}
  let errors=0;
  for(const c of cents){
   const input=nf.format(c/100),r=q.parseAmount(input);total++;
   if(c>1e11?r.ok:!r.ok||Math.round(r.value*100)!==c){errors++;failed++}
  }
  console.log(lang,errors,'failed of',cents.length)
 }
 console.log(file,{total,failed});if(failed)process.exitCode=1
}
