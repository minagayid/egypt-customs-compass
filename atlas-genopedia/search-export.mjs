// Exact lookup aliases, not general translation or an annotation/medical search.
const aliases=new Map([
  ['هيموغلوبين','hemoglobin'],['هيموجلوبين','hemoglobin'],['هيموغلوبين الدم','hemoglobin'],['هيموجلوبين الدم','hemoglobin'],['خضاب الدم','hemoglobin'],
  // Exact chain names from reviewed human alpha/beta globin. Generic
  // hemoglobin, fetal hemoglobin and alpha/beta mixtures are not collapsed.
  ['هيموغلوبين الفا','P69905'],['هيموجلوبين الفا','P69905'],['الفا غلوبين','P69905'],['الفا جلوبين','P69905'],
  ['وحدة الفا للهيموغلوبين','P69905'],['سلسلة الفا للهيموغلوبين','P69905'],
  ['هيموغلوبين بيتا','P68871'],['هيموجلوبين بيتا','P68871'],['بيتا غلوبين','P68871'],['بيتا جلوبين','P68871'],
  ['وحدة بيتا للهيموغلوبين','P68871'],['سلسلة بيتا للهيموغلوبين','P68871'],
  ['ميوغلوبين','myoglobin'],['ميوجلوبين','myoglobin'],
  ['انسولين','insulin'],['كولاجين','collagen'],['فيريتين','ferritin'],['كيراتين','keratin'],['البومين','albumin'],['البيومين','albumin'],['اكتين','actin'],
]);
export function resolveLookup(value){
  const display=String(value??'').normalize('NFKC').trim();
  if(!/\p{Script_Extensions=Arabic}/u.test(display))return {source:display};
  let term=display.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/gu,'')
    .replace(/[إأآٱ]/g,'ا').replace(/\s+/g,' ').replace(/^(?:بروتين|جين) /,'');
  if(/^[a-zA-Z][a-zA-Z0-9_-]{1,15}$/.test(term))return {source:term,mapped:true};
  // Check the whole phrase first; some names begin with those letters.
  const source=aliases.get(term)??(term.startsWith('ال')?aliases.get(term.slice(2)):null);
  return source?{source,mapped:true}:{source:null};
}
export function exportSequence({id,length,sequence}={}){
  const accession=/^(?:[OPQ][0-9][A-Z0-9]{3}[0-9]|[A-NR-Z][0-9](?:[A-Z][A-Z0-9]{2}[0-9]){1,2})$/;
  if(!accession.test(id??'')||typeof sequence!=='string'||!Number.isSafeInteger(length)||sequence.length!==length||length<1||length>20_000||!/^[A-Z]+$/.test(sequence))return null;
  const lines=sequence.match(/.{1,60}/g).join('\n');
  const sourceUrl=`https://www.uniprot.org/uniprotkb/${id}/entry`;
  return {sequence,fasta:`>${id} source=${sourceUrl}\n${lines}\n`,filename:`${id}.fasta`};
}
