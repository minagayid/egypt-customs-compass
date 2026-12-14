import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {runInNewContext} from "node:vm";

const box={module:{exports:{}}};
runInNewContext(readFileSync(new URL("../site/innovator-preview/app.js",import.meta.url),"utf8"),box);
const {paper,groupPapers,fromSaved}=box.module.exports;

test("case-insensitive DOI overlap keeps both provenances on one paper through storage",()=>{
  const doi="10.1021/acs.nanolett.5c05975";
  const a=paper("Crossref",doi.toUpperCase(),"A paper","2026");
  const b=paper("Europe PMC","41830925","A paper","2026",doi);
  const [unique,...unexpected]=groupPapers([a,b]);
  assert.equal(unexpected.length,0);
  const reopened=fromSaved(JSON.parse(JSON.stringify(unique)));
  assert.equal(reopened.doi,doi);
  assert.equal(reopened.sources.map(x=>x.url).join(" "),
    "https://doi.org/"+doi+" https://europepmc.org/article/MED/41830925");
});

test("matching titles and absent DOI do not establish identity",()=>{
  const a=paper("Crossref","10.5555/paper","Same title","2026");
  const b=paper("Europe PMC","10","Same title","2026");
  const c=paper("Europe PMC","11","Same title","2026","not a doi");
  assert.equal(groupPapers([a,b,c]).length,3);
});

test("a bare legacy PMID only joins a unique proven DOI bridge",()=>{
  const old=fromSaved({source:"Europe PMC",id:"10",title:"Old",url:"https://untrusted.invalid"});
  const one=paper("Europe PMC","10","Reported","2026","10.5555/one");
  const two=paper("Europe PMC","10","Conflicting","2026","10.5555/two");
  assert.equal(old.url,"https://europepmc.org/article/MED/10");
  assert.equal(groupPapers([old,one]).length,1);
  assert.equal(groupPapers([old,one,two]).length,3);
});

test("restored extra links must be known sources and consistent with the paper DOI",()=>{
  const a=paper("Crossref","10.5555/paper","A paper","2026");
  const reopened=fromSaved({...a,sources:[
    {source:"unknown",id:"1",url:"https://untrusted.invalid"},
    {source:"Crossref",id:"10.5555/unrelated"},
    {source:"Europe PMC",id:"20",url:"https://untrusted.invalid"},
  ]});
  assert.equal(reopened.sources.length,2);
  assert.equal(reopened.sources[1].url,"https://europepmc.org/article/MED/20");
});

test("publication cutoff is inclusive and requires a valid year, month and day",()=>{
  const {crossrefDay,filterPapers}=box.module.exports;
  assert.equal(crossrefDay([2024,2,29]),"2024-02-29");
  for(const parts of [[2023,2,29],[2023,2],[2023,13,1],[2023,1,0]]) assert.equal(crossrefDay(parts),null);
  const a=paper("Crossref","10.5555/a","Cooling review","2024",null,"2024-02-29");
  const b=paper("Crossref","10.5555/b","Cooling follow-up","2024",null,"2024-03-01");
  const c=paper("Europe PMC","321","Cooling undated","2020");
  const matched=filterPapers([a,b,c],"cool","2024-02-29");
  assert.equal(matched.length,1); assert.equal(matched[0].id,a.id);
  assert.equal(filterPapers([a,b,c],"cool","").length,3);
  assert.equal(filterPapers([a,b,c],"cool","2024-02-30").length,0);
});

test("conflicting publication dates stay excluded after storage roundtrip",()=>{
  const {filterPapers}=box.module.exports;
  const a=paper("Crossref","10.5555/a","A paper","2024",null,"2024-01-01");
  const b=paper("Crossref","10.5555/a","A paper","2024",null,"2024-01-02");
  const [unique]=groupPapers([a,b]);
  const restored=fromSaved(JSON.parse(JSON.stringify(unique)));
  assert.equal(restored.dateConflict,true);
  assert.equal(restored.publicationDate,null);
  assert.equal(filterPapers([restored],"","2024-12-31").length,0);
});

test("manual patent query uses bounded structured fields with no executable controls",()=>{
  const {buildPatentQuery}=box.module.exports;
  assert.equal(buildPatentQuery({phrase:"cooling panels",publication:"EP 1000000 B1",ipc:"F24S 10/00",cutoff:"2020-12-31"}),'ta="cooling panels" AND pn=EP1000000B1 AND ipc=F24S10/00 AND pd <= 20201231');
  assert.equal(buildPatentQuery({cutoff:"2020-12-31"}),null);
  assert.equal(buildPatentQuery({phrase:'solar" OR "other'}),null);
  assert.equal(buildPatentQuery({publication:"EP123456/anything"}),null);
  assert.equal(buildPatentQuery({ipc:"F24S*"}),null);
  assert.equal(buildPatentQuery({phrase:"heat",cutoff:"2020-11-31"}),null);
});
