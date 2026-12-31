// Use only publicly shared product links. Never send a draft or customs declaration.
export function publicLink(raw){
  const url=new URL(raw);
  if(url.protocol!=='https:'||url.username||url.password||url.port||url.search||url.hash||
     !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname)||/\.(local|internal|localhost|lan|test)$/i.test(url.hostname))throw Error('link');
  return url.href;
}
export function checkedPrice(read){
  const p=read?.price;
  if(read?.kind!=='link'||!read.title||!p||p.note||!['the page','the symbol on the page','the $ sign and the site domain'].includes(p.currency_from)||
     !/^[A-Z]{3}$/.test(p.currency)||!Number.isFinite(p.amount)||p.amount<=0||p.amount>1e9)throw Error('price');
  const amount=String(p.as_printed).trim().replace(/^(?:[A-Z]{3}|US\s*\$|[$£€₹])\s*/,'').replace(/\s*[A-Z]{3}$/,'');
  if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,4})?$/.test(amount)||Number(amount.replaceAll(',',''))!==p.amount)throw Error('format');
  return {title:String(read.title).slice(0,160),amount:p.amount,currency:p.currency,read_at:read.at};
}
export function median(values){
  const a=values.slice().sort((a,b)=>a-b),i=Math.floor(a.length/2);
  return a.length%2?a[i]:(a[i-1]+a[i])/2;
}
export async function compare(links,target,signal,request=fetch){
  if(!/^[A-Z]{3}$/.test(target))throw Error('currency');
  const urls=[...new Set(links.map(publicLink))];
  if(!urls.length||urls.length>5)throw Error('count');
  const rates=new Map([['EGP',{rate:1}]]);
  async function rate(code){
    if(!rates.has(code)){
      const response=await request('/api/customs/fx?base='+code+'&quote=EGP',{signal,credentials:'omit'});
      if(!response.ok)throw Error('rate');
      const r=await response.json();
      if(!r.ok||r.base!==code||r.quote!=='EGP'||!Number.isFinite(r.rate)||r.rate<=0||
        !/^\d{4}-\d\d-\d\d$/.test(r.as_of)||!r.source||new Date(r.as_of).toISOString().slice(0,10)!==r.as_of||
        r.as_of>new Date().toISOString().slice(0,10))throw Error('rate');
      rates.set(code,{rate:r.rate,date:r.as_of,source:r.source});
    }
    return rates.get(code);
  }
  const rows=[];
  for(const url of urls){
    if(signal.aborted)break;
    try{
      const response=await request('/api/customs/estimate',{method:'POST',credentials:'omit',signal,
        headers:{'content-type':'application/json'},body:JSON.stringify({input:url,kind:'link',jurisdiction:'EG'})});
      const data=await response.json();
      if(!response.ok && !data.read)throw Error('source');
      const price=checkedPrice(data.read);
      const fx=price.currency===target?null:{from:await rate(price.currency),to:await rate(target)};
      const value=fx?price.amount*fx.from.rate/fx.to.rate:price.amount;
      if(!(value>=0.00005&&value<=1e9))throw Error('range');
      rows.push({...price,url,fx,value:Number(value.toFixed(4)),target});
    }catch{rows.push({url,unavailable:true});}
  }
  return rows;
}
export function offerPanel(host,ar,getCurrency,apply){
  const t=(en,arabic)=>ar?arabic:en;
  function add(parent,tag,text){
    const n=document.createElement(tag);n.textContent=text;parent.appendChild(n);return n;
  }
  const box=add(host,'details','');
  add(box,'summary',t('Compare supplier prices','قارن أسعار الموردين'));
  const label=add(box,'label',t('Paste up to 5 public HTTPS product links, one per line. Same model, pack and condition. Remove tracking and private links. Atlas and its page readers will open the links.','حط لحد ٥ روابط منتجات عامة HTTPS، كل رابط في سطر، لنفس الموديل والعبوة والحالة. احذف معاملات التتبع وأي روابط خاصة. أطلس وخدمات قراءة الصفحات هتفتح الروابط.'));
  const links=add(label,'textarea','');links.dir='ltr';links.rows=3;links.style.width='100%';
  const go=add(box,'button',t('Read prices','اقرأ الأسعار'));go.type='button';go.className='btn small';
  const info=add(box,'p','');info.setAttribute('role','status');
  const out=add(box,'div','');
  let ctl;
  function clear(){ctl?.abort();ctl=null;go.disabled=false;info.textContent='';out.replaceChildren();}
  links.oninput=clear;
  go.onclick=async()=>{
    clear();const token=ctl=new AbortController(),target=getCurrency();
    go.disabled=true;info.textContent=t('Checking listings…','جاري مراجعة العروض…');
    const timer=setTimeout(()=>token.abort(),45000);
    try{
      const rows=await compare(links.value.trim().split(/\s+/).filter(Boolean),target,token.signal);
      if(token!==ctl)return;
      if(token.signal.aborted||getCurrency()!==target)throw Error();
      const priced=rows.filter(x=>!x.unavailable);
      const sellers=new Set(priced.map(x=>new URL(x.url).hostname.replace(/^www\./,'')));
      const summary=priced.length>=2&&sellers.size===priced.length?
        t('Median listing price ','وسيط أسعار العرض ')+median(priced.map(x=>x.value)).toFixed(2)+' '+target:
        t('Need comparable prices from different sites for a median.','حساب الوسيط محتاج عروض قابلة للمقارنة من مواقع مختلفة.');
      info.textContent=priced.length+'/'+rows.length+' · '+summary+t(' · Check the item and pack before use. Excludes additional freight and duty.',' · راجع المنتج والعبوة قبل الاختيار. لا يشمل الشحن الإضافي والجمارك.');
      for(const row of rows){
        const line=add(out,'p',''),a=add(line,'a',new URL(row.url).hostname);
        a.href=row.url;a.target='_blank';a.rel='noreferrer noopener';
        if(row.unavailable){add(line,'span',t(' · No unambiguous price',' · مفيش سعر مؤكد'));continue;}
        add(line,'span',' · '+row.title+' · '+row.amount+' '+row.currency+' → '+row.value+' '+target+
          (row.fx?' · FX '+[row.fx.from.date,row.fx.to.date].filter(Boolean).join(' / '):''));
        const choose=add(line,'button',t('Use this price','استخدم السعر'));choose.type='button';choose.className='btn small';
        choose.onclick=()=>{if(target!==getCurrency()||apply(row)===false){clear();info.textContent=t('Check market and currency again.','راجع السوق والعملة مرة تانية.');return;}
          info.textContent=t('Applied one listing. Verify quantity and shipping.','استخدمنا سعر عرض واحد. راجع الكمية والشحن.');};
      }
    }catch{if(ctl===token)info.textContent=t('Check public links and currency or retry.','راجع الروابط العامة والعملة أو جرّب تاني.');}
    finally{clearTimeout(timer);if(ctl===token)go.disabled=false;}
  };
  return clear;
}
