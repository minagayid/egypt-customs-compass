'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {S,LANGS}=require('../atlas-dentaloop/lab/i18n.js');
const fragments={
 en:['not loaded on this page','No lab’s consent to receive cases is verified','Recording an order does not send it to a lab','lab routing is not available here'],
 ar:['مش بتتحمل على الصفحة دي','مفيش موافقة موثقة من أي معمل على استقبال الحالات','تسجيل طلب مش معناه إرساله للمعمل','توجيه الطلبات للمعامل مش متاح هنا'],
 fr:['n’est pas chargée sur cette page','Aucun consentement de laboratoire à recevoir des cas n’est vérifié','Enregistrer un bon ne l’envoie pas à un laboratoire','l’acheminement vers un laboratoire n’est pas disponible ici'],
 es:['no se carga en esta página','No hay consentimiento verificado de ningún laboratorio para recibir casos','Registrar un pedido no lo envía a un laboratorio','la derivación a laboratorios no está disponible aquí'],
 de:['wird auf dieser Seite nicht geladen','Keine Einwilligung eines Labors zur Fallannahme ist bestätigt','Das Erfassen eines Auftrags sendet ihn nicht an ein Labor','eine Weiterleitung an Labore ist hier nicht verfügbar'],
 ru:['не загружается на этой странице','Согласие лабораторий на приём случаев не подтверждено','Регистрация заказа не отправляет его в лабораторию','маршрутизация в лаборатории здесь недоступна'],
 hi:['इस पेज पर लोड नहीं होती','केस लेने के लिए किसी लैब की सहमति सत्यापित नहीं है','ऑर्डर दर्ज करना उसे लैब में नहीं भेजता','यहाँ लैब को भेजने की सुविधा उपलब्ध नहीं है'],
 'zh-hans':['不在此页面加载','尚未核实任何技工所同意接收病例','记录订单并不会将其发送给技工所','本页面不提供病例转送功能']
};
test('all eight languages retain explicit unavailable-directory messages',()=>assert.deepEqual([...LANGS].sort(),Object.keys(fragments).sort()));
for(const lang of LANGS){
 test(lang+' public unavailable-directory copy distinguishes record and routing',()=>{
   for(const fragment of fragments[lang])assert.ok(S[lang].labs_private.includes(fragment),fragment);
   assert.doesNotMatch(S[lang].labs_private,/\b45\b/);
 });
}
