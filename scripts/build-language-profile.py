"""Refresh local Latin-script trigrams from published Atlas UI strings only."""
import ast
import collections
import json
from pathlib import Path
import re
import unicodedata

root = Path(__file__).resolve().parent
profiles = {}
for lang in ('en', 'fr', 'de', 'es'):
    path = root / ('build-atlas-pages.py' if lang == 'en' else f'atlas_{lang}.py')
    counts = collections.Counter()
    for node in ast.walk(ast.parse(path.read_text(encoding='utf8'))):
        if not isinstance(node, ast.Constant) or not isinstance(node.value, str):
            continue
        text = node.value
        if not 20 <= len(text) <= 450 or text.count(' ') < 3 or any(c in text for c in '<>{}=/'):
            continue
        if lang == 'en' and (not text.isascii() or not re.search(r'\b(the|to|of|a|is|an|and|in|your|with|from)\b', text.lower())):
            continue
        text = unicodedata.normalize('NFD', text.lower())
        for word in re.findall('[a-z]+', ''.join(c for c in text if not unicodedata.combining(c))):
            padded = '_' + word + '_'
            counts.update(padded[i:i+3] for i in range(len(word)))
    profiles[lang] = ''.join(k for k, n in counts.most_common(1800) if n >= 2)
target = root.parent / 'lib/text/language-signal.mjs'
marker = '// Generated Latin profiles'
code = target.read_text(encoding='utf8').split(marker)[0].rstrip()
target.write_text(code + '\n\n' + marker + ' from scripts/build-language-profile.py\nconst PROFILE = ' +
                  json.dumps(profiles, separators=(',', ':')) + ';\n', encoding='utf8')
