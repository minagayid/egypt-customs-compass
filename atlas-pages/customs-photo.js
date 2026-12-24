(() => {
  'use strict';
  const field=document.querySelector('#cc-ask'), intro=document.querySelector('#cc-ask-privacy');
  if(!field||!intro) return;
  const copy={
    en:['Describe with a photo','Only a public product photo (JPEG or PNG, up to 6 MiB). Clicking Read sends a smaller copy to Cloudflare Workers AI, without amounts. Do not use an invoice, face, address or private file. AI can misread text and numbers; check them.','Read photo','Suggested description','Use reviewed description','Reading…','Could not read the photo. Use a clear JPG or PNG, or type the product description.','Photo reading is temporarily unavailable. Enter the description by hand.','No clear public product photo was detected. Type the description instead.','Copied to the text box. No estimate was requested.'],
    ar:['وصف المنتج بالصورة','استخدم صورة عامة للمنتج بس (JPEG أو PNG لحد 6 MiB). زر القراءة بيبعت نسخة أصغر إلى Cloudflare Workers AI من غير مبالغ. ما تبعتش فاتورة أو وش أو عنوان أو ملف خاص. الـAI ممكن يغلط في الكلام والأرقام؛ راجعهم.','اقرأ الصورة','الوصف المقترح','استخدم الوصف بعد مراجعته','جاري القراءة…','ما قدرناش نقرا الصورة. جرّب JPG أو PNG واضحة، أو اكتب الوصف.','قراية الصور مش متاحة دلوقتي. اكتب الوصف بنفسك.','ما ظهرش منتج عام واضح في الصورة. اكتب الوصف بدلها.','الوصف اتنسخ لخانة النص. مفيش تقدير اتطلب.'],
    de:['Produktfoto beschreiben','Nur ein öffentliches Produktfoto (JPEG/PNG, bis 6 MiB). Lesen sendet eine kleinere Kopie ohne Beträge an Cloudflare Workers AI. Keine Rechnung, Gesichter, Adresse oder private Datei. KI kann Zahlen und Text falsch lesen; bitte prüfen.','Foto lesen','Vorgeschlagene Beschreibung','Geprüfte Beschreibung übernehmen','Wird gelesen…','Foto nicht lesbar. Verwenden Sie ein klares JPG/PNG oder geben Sie die Beschreibung ein.','Fotoerkennung vorübergehend nicht verfügbar. Beschreibung eingeben.','Kein eindeutiges öffentliches Produktfoto erkannt. Beschreibung eingeben.','In das Textfeld kopiert. Keine Schätzung angefragt.'],
    es:['Describir con una foto','Solo una foto pública del producto (JPEG/PNG, hasta 6 MiB). Leer envía una copia más pequeña a Cloudflare Workers AI, sin importes. No incluyas facturas, rostros, direcciones ni archivos privados. La IA puede equivocarse con el texto y los números; revísalos.','Leer foto','Descripción sugerida','Usar la descripción revisada','Leyendo…','No se pudo leer. Usa un JPG/PNG claro o escribe la descripción.','La lectura no está disponible por ahora. Escribe la descripción.','No se detectó una foto pública clara del producto. Escribe la descripción.','Texto copiado. No se solicitó una estimación.'],
    fr:['Décrire avec une photo','Photo publique du produit uniquement (JPEG/PNG, jusqu’à 6 Mio). Lire envoie une copie réduite à Cloudflare Workers AI, sans montants. N’envoyez ni facture, ni visage, ni adresse, ni fichier privé. Vérifiez le texte et les chiffres lus par l’IA.','Lire la photo','Description proposée','Utiliser la description vérifiée','Lecture…','Photo illisible. Utilisez un JPG/PNG net ou saisissez la description.','Lecture indisponible pour le moment. Saisissez la description.','Aucune photo publique claire d’un produit détectée. Saisissez la description.','Texte copié. Aucune estimation demandée.'],
    hi:['फ़ोटो से विवरण पाएँ','सिर्फ़ सार्वजनिक उत्पाद फ़ोटो (JPEG/PNG, अधिकतम 6 MiB)। पढ़ें दबाने पर छोटी कॉपी Cloudflare Workers AI पर जाती है, रकम नहीं। बिल, चेहरा, पता या निजी फ़ाइल न भेजें। AI का पाठ और अंक जाँच लें।','फ़ोटो पढ़ें','सुझाया गया विवरण','जाँचा गया विवरण इस्तेमाल करें','पढ़ रहे हैं…','फ़ोटो नहीं पढ़ी जा सकी। साफ़ JPG/PNG दें या विवरण लिखें।','फ़ोटो पढ़ना अभी उपलब्ध नहीं है। विवरण लिखें।','उत्पाद की साफ़ सार्वजनिक फ़ोटो नहीं मिली। विवरण लिखें।','पाठ कॉपी हुआ। अनुमान का अनुरोध नहीं भेजा गया।'],
    ru:['Описание по фото','Только общедоступное фото товара (JPEG/PNG, до 6 МиБ). Кнопка отправляет уменьшенную копию без сумм в Cloudflare Workers AI. Не отправляйте счета, лица, адреса или частные файлы. Проверяйте текст и числа: ИИ может ошибаться.','Прочитать фото','Предлагаемое описание','Использовать проверенное описание','Чтение…','Фото не прочитано. Используйте чёткое JPG/PNG или введите описание.','Чтение временно недоступно. Введите описание.','Не распознано чёткое общедоступное фото товара. Введите описание.','Текст скопирован. Расчёт не запрашивался.'],
    'zh-hans':['用照片描述商品','仅限公开商品照片（JPEG/PNG，不超过 6 MiB）。点击读取会将缩小的照片发送到 Cloudflare Workers AI，不含金额。请勿上传发票、人脸、地址或私密文件。AI 可能读错文字和数字，请核对。','读取照片','建议描述','使用已核对的描述','读取中…','无法读取照片。请使用清晰的 JPG/PNG 或直接输入描述。','暂时无法读取照片。请输入描述。','未识别到清晰的公开商品照片。请输入描述。','已复制到文本框。未提交估算。']
  };
  const texts=copy[document.documentElement.lang]||copy.en;
  const create=(tag,t)=>{const e=document.createElement(tag);if(t)e.textContent=t;return e;};
  const box=create('details'), summary=create('summary',texts[0]), hint=create('p',texts[1]);
  const picker=create('input'), read=create('button',texts[2]), suggestion=create('textarea');
  const use=create('button',texts[4]), status=create('p');
  box.id='cc-photo-reader';picker.type='file';picker.accept='image/jpeg,image/png';
  hint.id='cc-photo-note';picker.setAttribute('aria-label',texts[0]);picker.setAttribute('aria-describedby',hint.id);
  picker.autocomplete='off';suggestion.autocomplete='off';suggestion.maxLength=600;
  suggestion.setAttribute('aria-label',texts[3]);suggestion.setAttribute('dir','auto');
  for(const b of [read,use]){b.type='button';b.className='btn ghost small';}
  status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  read.disabled=true;use.hidden=true;suggestion.hidden=true;
  box.append(summary,hint,picker,read,status,suggestion,use);intro.after(box);
  let generation=0, controller=null;
  const reset=()=>{generation++;controller?.abort();controller=null;
    suggestion.value='';suggestion.hidden=use.hidden=true;
    status.textContent='';read.disabled=!picker.files?.length;};
  picker.addEventListener('change',reset);
  box.addEventListener('toggle',()=>{if(!box.open){picker.value='';reset();}});

  // Check declared dimensions before decoding a compressed image.
  function sizeOf(bytes, mime) {
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    if(mime==='image/png') {
      if(bytes.length<33||view.getUint32(0)!==0x89504e47||view.getUint32(4)!==0x0d0a1a0a||
        view.getUint32(8)!==13||view.getUint32(12)!==0x49484452) return null;
      return {width:view.getUint32(16),height:view.getUint32(20)};
    }
    if(bytes[0]!==255||bytes[1]!==216) return null;
    for(let i=2;i+8<bytes.length;) {
      if(bytes[i++]!==255) return null;
      while(bytes[i]===255)i++;
      const tag=bytes[i++];
      if(tag===0xda||tag===0xd9) return null;
      const size=(bytes[i]<<8)|bytes[i+1];
      if(size<2||i+size>bytes.length) return null;
      if([0xc0,0xc1,0xc2].includes(tag)&&size>=8) return {
        height:(bytes[i+3]<<8)|bytes[i+4],width:(bytes[i+5]<<8)|bytes[i+6]};
      i+=size;
    }
    return null;
  }
  async function prepare(file){
    if(!file||!['image/jpeg','image/png'].includes(file.type)||file.size<33||file.size>6*1024*1024) throw Error('invalid');
    const dim=sizeOf(new Uint8Array(await file.arrayBuffer()),file.type);
    if(!dim?.width||!dim?.height||dim.width>8192||dim.height>8192||dim.width*dim.height>16000000) throw Error('invalid');
    const bitmap=await createImageBitmap(file);
    try {
      if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>16000000) throw Error('invalid');
      const canvas=create('canvas'),ctx=canvas.getContext('2d');
      /* One encode at one quality is not enough: a detailed 1280px photo can still pass a
         megabyte at 0.82 and then be refused as an invalid image, which reads to the person as
         "your photo is not a photo". Step the quality down, then the size, keeping the aspect
         ratio and never cropping - a receipt stays a receipt, its text legible, rather than
         being squeezed until the model reads it as something else. */
      let blob=null;
      for(const [side,quality] of [[1280,0.82],[1280,0.68],[1024,0.68],[800,0.6]]){
        const r=Math.min(1,side/Math.max(bitmap.width,bitmap.height));
        canvas.width=Math.max(1,Math.round(bitmap.width*r));canvas.height=Math.max(1,Math.round(bitmap.height*r));
        ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
        blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
        if(blob&&blob.type==='image/jpeg'&&blob.size<=1024*1024) break;
        blob=null;
      }
      if(!blob) throw Error('invalid');
      return blob;
    }finally{bitmap.close();}
  }
  read.addEventListener('click',async()=>{
    if(read.disabled||!picker.files?.length)return;
    const own=++generation, file=picker.files[0], abort=new AbortController();
    controller=abort;read.disabled=true;use.hidden=suggestion.hidden=true;suggestion.value='';
    status.textContent=texts[5];
    let err=6,timer;
    try{
      const img=await prepare(file);
      if(own!==generation)return;
      err=7;timer=setTimeout(()=>abort.abort(),18000);
      const rsp=await fetch('/api/customs/photo',{method:'POST',credentials:'omit',
        referrerPolicy:'no-referrer',headers:{'content-type':'image/jpeg'},
        body:img,signal:abort.signal,cache:'no-store'});
      const data=await rsp.json();
      if(own!==generation)return;
      if(!rsp.ok||data?.ok!==true) {
        err=data?.error==='invalid_image'||data?.error==='too_large'?6:data?.error==='not_a_product'?8:7;
        throw Error('unavailable');
      }
      if(typeof data.description!=='string'||!data.description.trim()||data.description.length>600) throw Error('unavailable');
      suggestion.value=data.description;suggestion.hidden=use.hidden=false;status.textContent=texts[3];suggestion.focus();
    }catch{if(own===generation)status.textContent=texts[err];}
    finally{clearTimeout(timer);if(own===generation){controller=null;read.disabled=false;}}
  });
  use.addEventListener('click',()=>{
    if(!suggestion.hidden&&suggestion.value.trim()){
      field.value=suggestion.value.trim().slice(0,600);
      field.dispatchEvent(new Event('input',{bubbles:true}));
      picker.value='';reset();field.focus();status.textContent=texts[9];
    }
  });
})();
