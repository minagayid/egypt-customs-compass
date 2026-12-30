import math,sys,json,xml.etree.ElementTree as tree,re
out=[]
for it in json.load(sys.stdin):
 r={'id':'ProCAD SVG independent'+it['id'],'pass':True}
 try:
  e=tree.fromstring(it['svg'])
  assert e.findtext('{*}title')=='ProCAD section test & <mesh>.obj'
  assert 'not millimetres' in e.findtext('{*}desc') and 'mm' not in e.attrib['width']
  d=e.find('{*}path').attrib['d']
  assert d.startswith('M ') and d.endswith(' Z')
  p=list(map(float,re.sub('[MLZ]',' ',d).split()))
  assert len(p)%2==0 and all(map(math.isfinite,p))
  for col,size in [(p[::2],it['x']),(p[1::2],it['z'])]:
   assert math.isclose(max(col)-min(col),size,rel_tol=.00001),(max(col)-min(col),size)
 except Exception as ex:
  r.update({'pass':False,'message':repr(ex)})
 out.append(r)
print(json.dumps(out))
