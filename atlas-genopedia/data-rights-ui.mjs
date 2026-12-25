/* The page shows data from four sources and only ever stated one of their
   licences, inside a loaded record. This panel states all four where a reader can
   find them without opening a record: the licence name, a link to the licence, and
   a link to the source's own terms.

   The licence names stay as they are written - CC BY 4.0, CC0 1.0 - because they
   are identifiers, not prose. Everything around them is in the reader's language. */

export const dataRightsCopy = {
  en: {
    title: 'Data and licences',
    licence: 'licence',
    terms: 'terms',
    publicDomain: 'US public domain',
    ncbiCaveat: 'NCBI’s site also carries third-party material that may be copyrighted.',
    note: 'Fetched data is shown as its source published it. Nothing here is a licence to practise anything a record describes, and some UniProt data may be covered by patents or other rights.',
  },
  ar: {
    title: 'البيانات والتراخيص',
    licence: 'الترخيص',
    terms: 'الشروط',
    publicDomain: 'ملكية عامة أمريكية',
    ncbiCaveat: 'موقع NCBI يحتوي أيضًا على مواد من أطراف ثالثة قد تكون محمية بحقوق نشر.',
    note: 'البيانات المعروضة كما نشرها مصدرها. لا شيء هنا ترخيص لممارسة ما يصفه أي سجل، وبعض بيانات UniProt قد تكون مشمولة ببراءات أو حقوق أخرى.',
  },
  fr: {
    title: 'Données et licences',
    licence: 'licence',
    terms: 'conditions',
    publicDomain: 'domaine public américain',
    ncbiCaveat: 'Le site NCBI contient aussi des éléments de tiers qui peuvent être protégés par le droit d’auteur.',
    note: 'Les données sont affichées telles que leur source les a publiées. Rien ici n’autorise à pratiquer ce qu’un enregistrement décrit, et certaines données UniProt peuvent être couvertes par des brevets ou d’autres droits.',
  },
  es: {
    title: 'Datos y licencias',
    licence: 'licencia',
    terms: 'condiciones',
    publicDomain: 'dominio público de EE. UU.',
    ncbiCaveat: 'El sitio de NCBI también incluye material de terceros que puede estar protegido por derechos de autor.',
    note: 'Los datos se muestran tal como los publicó su fuente. Nada de esto autoriza a ejercer lo que describe un registro, y algunos datos de UniProt pueden estar cubiertos por patentes u otros derechos.',
  },
  de: {
    title: 'Daten und Lizenzen',
    licence: 'Lizenz',
    terms: 'Bedingungen',
    publicDomain: 'US-amerikanische Gemeinfreiheit',
    ncbiCaveat: 'Die NCBI-Website enthält auch Material Dritter, das urheberrechtlich geschützt sein kann.',
    note: 'Daten werden so gezeigt, wie ihre Quelle sie veröffentlicht hat. Nichts hier ist eine Erlaubnis, auszuüben, was ein Eintrag beschreibt, und einige UniProt-Daten können durch Patente oder andere Rechte geschützt sein.',
  },
  ru: {
    title: 'Данные и лицензии',
    licence: 'лицензия',
    terms: 'условия',
    publicDomain: 'общественное достояние США',
    ncbiCaveat: 'На сайте NCBI есть также материалы третьих сторон, которые могут быть защищены авторским правом.',
    note: 'Данные показаны в том виде, в каком их опубликовал источник. Ничто здесь не является разрешением делать то, что описывает запись, и часть данных UniProt может быть защищена патентами или иными правами.',
  },
  hi: {
    title: 'डेटा और लाइसेंस',
    licence: 'लाइसेंस',
    terms: 'शर्तें',
    publicDomain: 'अमेरिकी सार्वजनिक डोमेन',
    ncbiCaveat: 'NCBI की साइट में तीसरे पक्ष की सामग्री भी है जो कॉपीराइट के अधीन हो सकती है।',
    note: 'डेटा वैसा ही दिखाया गया है जैसा उसके स्रोत ने प्रकाशित किया। यहाँ कुछ भी किसी रिकॉर्ड में बताए काम को करने का लाइसेंस नहीं है, और UniProt का कुछ डेटा पेटेंट या अन्य अधिकारों के अधीन हो सकता है।',
  },
  'zh-hans': {
    title: '数据与许可',
    licence: '许可',
    terms: '条款',
    publicDomain: '美国公有领域',
    ncbiCaveat: 'NCBI 网站还包含可能受版权保护的第三方材料。',
    note: '数据按来源发布时的原样显示。此处不构成对记录所描述内容的任何实施许可，部分 UniProt 数据可能受专利或其他权利保护。',
  },
};

const CC_BY = 'https://creativecommons.org/licenses/by/4.0/';
const CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/';

/* The four sources, in the order the page uses them. `licence` is the identifier a
   reader can look up; `licenceHref` is the licence text; `termsHref` is the
   source's own terms page, which is what actually governs the data. */
export const dataRightsSources = [
  { name: 'UniProt', licence: 'CC BY 4.0', licenceHref: CC_BY, termsHref: 'https://www.uniprot.org/help/license' },
  { name: 'RCSB PDB', licence: 'CC0 1.0', licenceHref: CC0, termsHref: 'https://www.wwpdb.org/about/usage-policies' },
  { name: 'AlphaFold DB', licence: 'CC BY 4.0', licenceHref: CC_BY, termsHref: 'https://alphafold.ebi.ac.uk/download' },
  { name: 'NCBI RefSeq', licenceKey: 'publicDomain', termsHref: 'https://www.ncbi.nlm.nih.gov/home/about/policies/' },
];

function node(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value !== null && value !== undefined) n.setAttribute(key, value);
  }
  n.append(...children.filter((x) => x !== null && x !== undefined).map((x) => (x instanceof Node ? x : document.createTextNode(String(x)))));
  return n;
}

function link(label, href) {
  return node('a', { href, rel: 'noopener noreferrer', target: '_blank' }, label);
}

/* A Latin identifier inside an Arabic paragraph is reordered by the bidi
   algorithm: "CC BY 4.0" can display as "4.0 BY CC", and a reader who looks that up
   finds nothing. dir="ltr" makes each run its own isolate, so the identifier shows
   in the order it is written whatever the paragraph's direction. The inline
   unicode-bidi is set as well, because the isolate must not depend on a stylesheet
   the page might replace. */
function ltrRun(text) {
  /* Only a Latin run needs the isolate. An Arabic phrase inside one would be
     pushed to the wrong end of the line, so it keeps the paragraph's direction. */
  if (!/^[\x20-\x7E]+$/.test(text)) return node('span', {}, text);
  const span = node('span', { dir: 'ltr' }, text);
  span.style.cssText = 'unicode-bidi:isolate';
  return span;
}

export function createDataRights(lang) {
  const c = dataRightsCopy[lang] ?? dataRightsCopy.en;
  const rows = dataRightsSources.map((source) => {
    const licenceName = source.licenceKey ? c[source.licenceKey] : source.licence;
    const parts = [ltrRun(source.name), ' — ', ltrRun(licenceName)];
    if (source.licenceHref) parts.push(' · ', link(c.licence, source.licenceHref));
    parts.push(' · ', link(c.terms, source.termsHref));
    return node('li', {}, ...parts);
  });
  const box = node('details', { class: 'box', id: 'data-rights' },
    node('summary', {}, c.title),
    node('ul', { class: 'data-rights-list' }, ...rows),
    node('p', { class: 'note' }, c.ncbiCaveat),
    node('p', { class: 'note' }, c.note));
  return box;
}
