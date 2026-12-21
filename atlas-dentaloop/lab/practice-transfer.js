/* Local practice handoff, not an order, signature or patient record. */
(function (root) {
 'use strict';
 var FORMAT='dentaloop.practice-case', MAX=16384, HEX=/^[0-9a-f]{64}$/;
 var NUM=['fdi','universal','palmer'], CHART=['crown','bridge','inlay','veneer','other'];
 function keys(o,k){return !!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(function(x){return Object.hasOwn(o,x)})}
 function inList(a,x){return Array.isArray(a)&&a.includes(x)}
 function sha(buf){
  if(!root.crypto||!root.crypto.subtle)return Promise.reject(new Error('hash_unavailable'));
  return root.crypto.subtle.digest('SHA-256',buf).then(function(d){
   return Array.from(new Uint8Array(d),function(b){return b.toString(16).padStart(2,'0')}).join('');
  });
 }
 function normalized(v,order,limit){
  function require(ok){if(!ok)throw new Error('invalid_case')}
  require(keys(v,['format','version','chart','design','scan'])&&v.format===FORMAT&&v.version===2);
  var c=v.chart,d=v.design,s=v.scan;
  require(keys(c,['system','permanent','indication','teeth'])&&inList(NUM,c.system)&&typeof c.permanent==='boolean'&&inList(CHART,c.indication));
  require(Array.isArray(c.teeth)&&c.teeth.length>=1&&c.teeth.length<=(c.permanent?32:20)&&new Set(c.teeth).size===c.teeth.length);
  require(c.teeth.every(function(f){return order.validFdi(f)&&(f<50)===c.permanent}));
  require(keys(d,['indication','material','units'])&&inList(order.INDICATIONS,d.indication)&&inList(order.MATERIALS,d.material));
  require(c.indication==='other'||c.indication===d.indication);
  require(Array.isArray(d.units)&&d.units.length===c.teeth.length);
  var fdis=new Set(), allowed=order.ROLES[d.indication];
  var units=d.units.map(function(u){
   require(keys(u,['fdi','role'])&&c.teeth.includes(u.fdi)&&!fdis.has(u.fdi)&&inList(allowed,u.role));fdis.add(u.fdi);
   return {fdi:u.fdi,role:u.role};
  }).sort(function(a,b){return a.fdi-b.fdi});
  require(s===null||(keys(s,['bytes','sha256'])&&Number.isSafeInteger(s.bytes)&&s.bytes>0&&s.bytes<=limit&&typeof s.sha256==='string'&&HEX.test(s.sha256)));
  return {format:FORMAT,version:2,chart:{system:c.system,permanent:c.permanent,indication:c.indication,teeth:c.teeth.slice().sort(function(a,b){return a-b})},design:{indication:d.indication,material:d.material,units:units},scan:s&&{bytes:s.bytes,sha256:s.sha256}};
 }
 function checksum(body){return sha(new TextEncoder().encode(JSON.stringify(body)))}
 async function pack(c,d,s,order,limit){
  var data=normalized({format:FORMAT,version:2,chart:c,design:d,scan:s},order,limit);
  return {data:data,sha256:await checksum(data)};
 }
 async function unpack(text,order,limit){
  if(typeof text!=='string'||text.length>MAX)throw new Error('invalid_case');
  var doc=JSON.parse(text);
  if(!keys(doc,['data','sha256'])||typeof doc.sha256!=='string'||!HEX.test(doc.sha256))throw new Error('invalid_case');
  var data=normalized(doc.data,order,limit);
  if(await checksum(data)!==doc.sha256)throw new Error('invalid_case');
  return data;
 }
 async function match(file,expected,limit){
  return !!(file&&expected&&file.size===expected.bytes&&file.size<=limit&&await sha(await file.arrayBuffer())===expected.sha256);
 }
 var api={maxCaseBytes:MAX,pack:pack,unpack:unpack,match:match,sha:sha};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 else root.DentaPracticeTransfer=api;
})(typeof globalThis!=='undefined'?globalThis:this);
