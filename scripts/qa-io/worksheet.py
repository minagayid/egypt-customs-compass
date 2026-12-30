from pathlib import Path
import csv,hashlib,io,json,subprocess
header='market regime component code description_as_published_in_source_language published_rate_text currency customs_value source read_on effective_from charges total_charges landed_total fx_as_of fx_source assumptions excludes citation'.split()
def verify(item):
    s=item['csv']
    assert s and s.startswith('\ufeff') and s.endswith('\r\n') and item['mime']=='text/csv;charset=utf-8'
    assert 'undefined' not in s and 'NaN' not in s and '"null"' not in s
    rows=list(csv.reader(io.StringIO(s[1:],newline=''),strict=True))
    assert rows[0]==header and all(len(r)==19 for r in rows)
    assert rows[-1]==['']*4+[item['scope']]+['']*14
    name=item['name']
    assert len(rows)=={'mixed':10,'multiple':7}.get(name,5)
    r=rows[1]
    val,amt,total={'partial':('40.00','3.00',''),'replaced':('60.25','3.00','63.25')}.get(name,('50.00','2.00','52.00'))
    assert r[:11]==['AU' if name=='partial' else 'EG','','duty','001.20','تجربة, "A" 中国','sample','EGP',val,'Fixture','2026-12-30','2026-01-01']
    assert r[11].startswith(f'Test: sample on {val} (base not stated) = {amt}') and 'ignore' not in r[11]
    assert r[12:14]==(['',''] if name=='partial' else [amt,total])
    assert r[14:16]==(['2024-02-29','Test — https://example.org/test'] if name=='fx' else ['',''])
    assert r[16].startswith('test only') and r[17:]==['X; Y','مرجع, "A"\r\nline 2']
    if name=='multiple':
        assert rows[2][12:14]==['',''] and [x[7] for x in rows[3:6]]==['50.00','40.00','']
        assert item['display'].startswith('—')
    else:
        localized=val.replace('.',',') if item['lang'] in ('de','fr','es','ru') else val
        assert item['display'].startswith(localized)
        if name=='mixed':
            assert rows[2][6:8]==['',''] and rows[3][:2]==['unknown','']
            assert [x[7] for x in rows[4:8]]==['50.00','','45.00','50.00']
        else:
            assert rows[2][7]==rows[3][7]==val
    if name=='partial': assert r[11].endswith('3.00 EGP') and 'Not full landed cost' in r[16]
def run(filename):
    s=json.loads(subprocess.check_output(['node','run.cjs',filename]))
    errors=[]
    exports=0
    for i in s:
        try:
            if 'csv' in i:
                exports+=1
                verify(i)
            else: assert i['ok']
        except AssertionError:
            errors.append([i['lang'],i['name']])
    assert exports==48
    return {'file':filename,'sha256':hashlib.sha256(Path(filename).read_bytes()).hexdigest(),'cases':len(s),'csv_cases':exports,'passed':len(s)-len(errors),'failed':len(errors),'failures':errors}
results=[run(f) for f in ["customs.js"]]
Path('results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
for r in results:print(r['file'],r['passed'],'/',r['cases'],'passed')
assert results[0]["failed"]==0
