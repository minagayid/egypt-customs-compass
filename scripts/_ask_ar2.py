import io

# 1. JS: correct field name, real markup (bdi), and the partial-total caveat.
p = 'atlas-pages/customs.js'
s = io.open(p, encoding='utf-8').read()

old = """      if (LANG === 'ar' && est.customs_value != null) {
        head.textContent = fmt(L('ask_total', ''), {
          total: bdi(moneyText(est.total, est.currency)),
          value: bdi(moneyText(est.customs_value, est.currency)),
          pct: bdi(est.total_percent_of_customs_value != null ? est.total_percent_of_customs_value + '%' : '\\u2014')
        });
      } else {"""
new = """      if (LANG === 'ar' && est.customs_value != null) {
        /* innerHTML, because bdi() is markup: the numbers must stay left to
           right inside an Arabic sentence, and the total is named as a partial
           one whenever a charge on the line could not be priced. */
        head.innerHTML = esc(fmt(L('ask_total', ''), {
          total: bdi(moneyText(est.total_charges, est.currency)),
          value: bdi(moneyText(est.customs_value, est.currency)),
          pct: bdi(est.total_percent_of_customs_value != null ? est.total_percent_of_customs_value + '%' : '\\u2014')
        })).replace(/&lt;bdi dir=&quot;ltr&quot;&gt;/g, '<bdi dir="ltr">').replace(/&lt;\\/bdi&gt;/g, '</bdi>')
          + (est.complete === false ? ' ' + esc(L('ask_partial', '')) : '');
      } else {"""
assert old in s, 'anchor 1'
s = s.replace(old, new, 1)
io.open(p, 'w', encoding='utf-8').write(s)
print('js patched')

# 2. one more key in every language
partial = {
 'en': 'Some charges on this line could not be priced, so this is what is worked out so far.',
 'ar': 'في رسوم على البند ده محسوبة ناقصة، فالرقم ده اللي اتحسب لحد دلوقتي.',
 'es': 'Algunos cargos de esta línea no se pudieron calcular, así que esto es lo calculado hasta ahora.',
 'de': 'Einige Abgaben dieser Position ließen sich nicht berechnen; das ist der bisher errechnete Betrag.',
 'fr': 'Certains droits de cette ligne n’ont pas pu être calculés ; voici ce qui est calculé à ce stade.',
 'ru': 'Часть сборов по этой строке рассчитать не удалось, поэтому это сумма на данный момент.',
 'hi': 'इस पंक्ति के कुछ शुल्क नहीं निकाले जा सके, इसलिए यह अब तक की गणना है।',
 'zh-hans': '该税则行的部分费用无法计算，这是目前算出的金额。',
}
bp = 'scripts/build-atlas-pages.py'
s = io.open(bp, encoding='utf-8').read()
for lang in ('en', 'ar'):
    i = s.index("I18N['customs']['%s'].update(dict(ask_total=" % lang)
    j = s.index('\n', i)
    s = s[:j + 1] + "I18N['customs']['%s'].update(dict(ask_partial=%r))\n" % (lang, partial[lang]) + s[j + 1:]
io.open(bp, 'w', encoding='utf-8').write(s)

mods = {'scripts/atlas_es.py': 'es', 'scripts/atlas_de.py': 'de', 'scripts/atlas_fr.py': 'fr',
        'scripts/atlas_ru.py': 'ru', 'scripts/atlas_hi.py': 'hi', 'scripts/atlas_zh.py': 'zh-hans'}
for path, lang in mods.items():
    s = io.open(path, encoding='utf-8').read()
    i = s.index("I18N['customs'].update(dict(ask_total=")
    j = s.index('\n', i)
    s = s[:j + 1] + "I18N['customs'].update(dict(ask_partial=%r))\n" % partial[lang] + s[j + 1:]
    io.open(path, 'w', encoding='utf-8').write(s)
print('dictionaries patched')
