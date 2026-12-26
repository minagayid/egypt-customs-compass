/* Bounded, rooted XML header recognition shared by the EPO number endpoints.
 * The publication identity is in the actual document element, not a tag-shaped
 * string in a comment, DTD, another root, or other processing instruction.
 * No external identifier or entity is resolved; this is not a full XML parser.
 */
export const EPO_HEADER_MAX_BYTES = 8192;
const MAX_TAG_CHARS = 2048;
const ROOT = '<ep-patent-document';
const DECL = '<?xml';
const COMMENT = '<!--';
const DOCTYPE = '<!DOCTYPE';
const white = ch => ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n';
const invalid = () => ({status:'invalid'});
const declaration = /^<\?xml[\t\r\n ]+version[\t\r\n ]*=[\t\r\n ]*(?:"1\.[01]"|'1\.[01]')(?:[\t\r\n ]+encoding[\t\r\n ]*=[\t\r\n ]*(?:"[uU][tT][fF]-8"|'[uU][tT][fF]-8'))?(?:[\t\r\n ]+standalone[\t\r\n ]*=[\t\r\n ]*(?:"(?:yes|no)"|'(?:yes|no)'))?[\t\r\n ]*\?>$/;
// A known EPO document type may name a SYSTEM or PUBLIC external identifier.
// The identifier is never fetched, and internal subsets/entity declarations are refused.
const doctype = /^<!DOCTYPE[\t\r\n ]+ep-patent-document(?:[\t\r\n ]+(?:SYSTEM[\t\r\n ]+(?:"[^"<]*"|'[^'<]*')|PUBLIC[\t\r\n ]+(?:"[^"<]*"|'[^'<]*')[\t\r\n ]+(?:"[^"<]*"|'[^'<]*')))?[\t\r\n ]*>$/;

// Find the end of one quoted tag without treating a literal '>' in an attribute
// value as its end. Any '<' or internal subset opener outside quotes is malformed.
function tagEnd(text,start,max){
 let quote='';
 for(let at=start;at<text.length;at+=1){
  if(at-start>=max)return {status:'invalid'};
  const ch=text[at];
  if(quote){if(ch===quote)quote='';else if(ch==='<')return {status:'invalid'};continue;}
  if(ch==='"'||ch==="'"){quote=ch;continue;}
  if(ch==='<'||ch==='['||ch===']')return {status:'invalid'};
  if(ch==='>')return {status:'ready',end:at+1};
 }
 return {status:'pending'};
}
function attributes(raw){
 const attrs=Object.create(null);
 const attr=/([A-Za-z_][A-Za-z0-9_.:-]*)[\t\r\n ]*=[\t\r\n ]*(?:"([^"<]*)"|'([^'<]*)')/y;
 let at=0;
 while(at<raw.length){
  const before=at;while(white(raw[at]))at+=1;
  if(at===raw.length)break;
  if(at===before)return null;
  attr.lastIndex=at;
  const m=attr.exec(raw);
  if(!m||Object.hasOwn(attrs,m[1]))return null;
  const value=m[2]===undefined?m[3]:m[2];
  // Attributes must not contain bare ampersands or invalid XML controls. Do not
  // expand entities; identity attributes below must be literal expected values.
  if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)||/&(?![A-Za-z_][A-Za-z0-9_.:-]*;|#\d+;|#x[0-9a-fA-F]+;)/.test(value))return null;
  attrs[m[1]]=value;at=attr.lastIndex;
 }
 return attrs;
}

/** Returns pending for an incomplete supported prefix, ready only for the actual
 * root opening element and its attributes, or invalid. Its byte budget applies
 * equally to a full response and a streaming prefix, including preamble bytes.
 */
export function readEpoRootPrefix(xml){
 if(typeof xml!=='string')return invalid();
 const text=xml.slice(0,EPO_HEADER_MAX_BYTES);
 const pending=()=>({status:text.length>=EPO_HEADER_MAX_BYTES?'invalid':'pending'});
 let at=text.charCodeAt(0)===0xfeff?1:0;
 const first=at;let sawDecl=false,sawDoctype=false,sawMisc=false;
 while(true){
  while(white(text[at]))at+=1;
  if(at>=text.length)return pending();
  const rest=text.slice(at);
  if(rest.startsWith(DECL)){
   // The XML declaration is permitted once, before other material or whitespace.
   if(sawDecl||sawDoctype||sawMisc||at!==first)return invalid();
   const end=text.indexOf('?>',at+DECL.length);
   if(end<0)return pending();
   const token=text.slice(at,end+2);if(!declaration.test(token))return invalid();
   sawDecl=true;at=end+2;continue;
  }
  if(rest.startsWith(COMMENT)){
   const end=text.indexOf('-->',at+COMMENT.length);
   if(end<0)return pending();
   const contents=text.slice(at+COMMENT.length,end);
   if(contents.includes('--')||contents.endsWith('-'))return invalid();
   sawMisc=true;at=end+3;continue;
  }
  if(rest.startsWith(DOCTYPE)){
   if(sawDoctype)return invalid();
   const end=tagEnd(text,at+DOCTYPE.length,MAX_TAG_CHARS);
   if(end.status!=='ready')return end.status==='pending'?pending():end;
   if(!doctype.test(text.slice(at,end.end)))return invalid();
   sawDoctype=true;at=end.end;continue;
  }
  if(rest.startsWith(ROOT)){
   const after=at+ROOT.length;
   if(after===text.length)return pending();
   if(!white(text[after])&&text[after]!=='>')return invalid();
   const end=tagEnd(text,after,MAX_TAG_CHARS);
   if(end.status!=='ready')return end.status==='pending'?pending():end;
   if(new TextEncoder().encode(text.slice(0,end.end)).length>EPO_HEADER_MAX_BYTES)return invalid();
   const attrs=attributes(text.slice(after,end.end-1));if(!attrs)return invalid();
   return {status:'ready',attrs,start:at,end:end.end};
  }
  // A stream may split the opening token itself. Wait only if the entire
  // available suffix is a prefix of a permitted token; other content fails.
  if([DECL,COMMENT,DOCTYPE,ROOT].some(token=>token.startsWith(rest)))return pending();
  return invalid();
 }
}
