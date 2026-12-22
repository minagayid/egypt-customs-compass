"""Build the robotic-surgery page and its locale copies from one copy file.

The page was hand-written in English while it was the only page in the project, and that was right
then: it was not linked from the site until it answered in all eight languages. It answers in one, so
the text lives in atlas-robotic/copy.json, one record per language, and this writes the page and each
locale directory from it. Numbers stay identical in every language and Latin digits are kept, which
is the rule every other page on the site follows.

    python3 scripts/build-robotic-page.py
"""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = ROOT / 'atlas-robotic'
ORDER = ['back', 'english_note', 'h1', 'lede', 'notcard', 'measured_h2', 'numbers',
         'calibration', 'target', 'table', 'table_note', 'read']
DIRS = {'ar': 'rtl'}
# The page answers in all eight languages, so it carries the site's own language switcher: the
# eight routes, each named in its own language, with the current one marked. The site's switcher
# is rendered per path by the page generator, and this page is not one of its pages.
LANGS = ('en', 'ar', 'es', 'de', 'fr', 'ru', 'hi', 'zh-hans')
LANG_LABEL = {'en': 'English', 'ar': 'العربية', 'es': 'Español', 'de': 'Deutsch',
              'fr': 'Français', 'ru': 'Русский', 'hi': 'हिन्दी', 'zh-hans': '简体中文'}
LANG_ARIA = {'en': 'Language: English', 'ar': 'اللغة: العربية', 'es': 'Idioma: Español',
             'de': 'Sprache: Deutsch', 'fr': 'Langue : français', 'ru': 'Язык: русский',
             'hi': 'भाषा: हिन्दी', 'zh-hans': '语言：简体中文'}


def switcher(lang):
    href = lambda code: '/robotic/' if code == 'en' else '/%s/robotic/' % code
    links = ''.join(
        '<li><a href="%s" hreflang="%s" lang="%s"%s>%s</a></li>'
        % (href(code), code, code, ' aria-current="true"' if code == lang else '', LANG_LABEL[code])
        for code in LANGS)
    return ('<nav class="langs" aria-label="%s"><ul class="langs-list">%s</ul></nav>'
            % (LANG_ARIA[lang], links))
# The robotic write-up carries the analytics beacon in English and Arabic only, by the owner's
# decision of 22 December 12:50. It is a public project page worth counting; the locales added
# after that decision are not on the beacon list, and exact match is the rule, so they get
# nothing until someone names them.
BEACON_LANGS = ('en', 'ar')
BEACON = ('<script defer src="https://static.cloudflareinsights.com/beacon.min.js" '
          "data-cf-beacon='{\"token\":\"b994731f7a3d48bfba7b6a87623cdc48\"}'></script>")
TITLES = {
    'en': ('Robotic surgery: what runs today | Atlas Workbench',
           'A surgical-robot system in simulation: what is real, what is a stub, and the one page a visitor can show to turn a render into a measurement.'),
}


def main():
    shell = (PAGE / 'page-shell.html').read_text(encoding='utf-8')
    copy = json.loads((PAGE / 'copy.json').read_text(encoding='utf-8'))
    written = []
    for lang, blocks in copy.items():
        missing = [k for k in ORDER if k not in blocks]
        if missing:
            print('%s is missing %s' % (lang, ', '.join(missing)), file=sys.stderr)
            return 1
        title, desc = TITLES.get(lang, TITLES['en'])
        body = switcher(lang) + '\n' + '\n'.join(blocks[k] for k in ORDER)
        html = (shell.replace('{{LANG}}', lang)
                     .replace('{{DIR}}', DIRS.get(lang, 'ltr'))
                     .replace('{{TITLE}}', title)
                     .replace('{{DESC}}', desc)
                     .replace('{{BODY}}', body))
        if lang in BEACON_LANGS:
            assert html.count('</head>') == 1
            html = html.replace('</head>', BEACON + '\n</head>', 1)
        target = PAGE / 'index.html' if lang == 'en' else PAGE / lang / 'index.html'
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(html, encoding='utf-8')
        written.append(target.relative_to(ROOT).as_posix())
    print('wrote ' + ', '.join(written))
    return 0


if __name__ == '__main__':
    sys.exit(main())
