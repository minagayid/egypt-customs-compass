import json,csv,re,sys
from pathlib import Path
p=Path(sys.argv[1])
results=json.loads((p/'checks.json').read_text())
def check(name,fn):
    try:
        assert fn()
        results.append(dict(name=name,pass_ok=True))
    except Exception as e:
        results.append(dict(name=name,pass_ok=False,error=str(e) or 'unexpected field value'))
papers=json.loads((p/'expected.json').read_text())
csvfile=p/'atlas-innovator-dossier.csv'
with csvfile.open(encoding='utf-8-sig',newline='') as f: rows=list(csv.DictReader(f,strict=True))
check('CSV BOM + 32-field layout',lambda:csvfile.read_bytes().startswith(b'\xef\xbb\xbf') and len(rows)==9 and all(len(r)==32 and None not in r.values() and 'publication_authority' in r and 'publication_subtype' in r for r in rows))
check('CSV author counts',lambda:all(int(r['author_count'])==d['authorCount'] for r,d in zip(rows,papers)))
check('CSV patent publication',lambda:rows[-1]['published']=='2025-01-01' and rows[-1]['number']=='TEST001' and rows[-1]['state']=='metadata_only')
check('CSV carries caution flags',lambda:rows[0]['range_status']=='outside' and rows[2]['retracted']=='yes')
ris=(p/'atlas-innovator-dossier.ris').read_text().splitlines()
entries=[]; curr={}; invalid=[]
for l in ris:
    m=re.fullmatch(r'([A-Z0-9]{2})  - (.*)',l)
    if not m:invalid.append(l);continue
    key,v=m.groups()
    curr.setdefault(key,[]).append(v)
    if key=='ER':entries.append(curr);curr={}
check('RIS lines and record boundaries',lambda:not invalid and not curr and len(entries)==9 and all(list(e)[0]=='TY' for e in entries))
check('RIS patent',lambda:entries[0]['TY']==['PAT'] and entries[0]['DA']==['2025-01-01'] and entries[0]['ID']==['TEST001'])
check('RIS carries caution flags',lambda:any('outside' in s for s in entries[1]['N1']) and any('retracted' in s for s in entries[3]['N1']))
text=(p/'atlas-innovator-dossier.txt').read_text()
for i,d in enumerate(papers):
    r=rows[i];e=entries[i+1]
    check('CSV title, ID, DOI, date and authors '+str(i),lambda:r['title']==d['title'] and r['record_id']==d['id'] and r['doi']==d['doi'] and r['published']==d['date'] and r['authors']=='; '.join(d['authorList']))
    check('RIS title, ID, DOI, date and authors '+str(i),lambda:e['TI']==[d['title'].replace('\n',' ')] and e['ID']==[d['id']] and e['DO']==[d['doi']] and e['DA']==[d['date']] and e.get('AU',[])==d['authorList'])
    check('TXT reference '+str(i),lambda:all(d[k] in text for k in ['title','id','doi','date']))
check('TXT source fallbacks and date',lambda:all(k in text for k in ['TEST001','2025-01-01','B: did not answer','Sample: 2 records']) and 'undefined' not in text)
rec=json.loads((p/'P00000.genopedia.json').read_text())
txt=(p/'P00000.genopedia.txt').read_text()
fa=(p/'P00000.fasta').read_text().splitlines()
check('JSON synthetic record',lambda:rec['protein']['name']=='تجربة' and rec['protein']['accession']=='P00000' and rec['sequence']['residues']=='X'*61 and rec['structures']['deposited']==rec['structures']['predicted']==None)
check('JSON TXT FASTA shared provenance',lambda:all(s in txt and s in fa[0] for s in [rec['sources'][0]['url'],rec['retrieved']]) and rec['retrieved']=='2026-12-01T12:00:00Z')
check('FASTA synthetic wrapping',lambda:fa[0].startswith('>P00000 ') and fa[1].startswith('; ') and fa[2:]==['X'*60,'X'])
check('TXT avoids invented zeros',lambda:'Isoelectric point: 0 ' not in txt and 'GRAVY: 0 ' not in txt)
for r in results:
    if 'pass_ok' in r:r['pass']=r.pop('pass_ok')
failed=[r['name']for r in results if not r['pass']]
summary={'total':len(results),'passed':len(results)-len(failed),'failed':failed}
print(summary)
(p/'results.json').write_text(json.dumps({**summary,'checks':results},indent=2,ensure_ascii=False))
sys.exit(bool(failed))
