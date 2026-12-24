"""HTML to Markdown, for the pages this bundle serves.

An agent that asks for a page with `Accept: text/markdown` should get the same page as
markdown, not HTML it has to strip. Cloudflare's own Markdown for Agents does that at
the edge, but it is a zone setting sold with Pro and above and this project is a
pages.dev hostname on the free plan, so the conversion happens here instead: once, at
build time, into a .md file beside every page. functions/_middleware.js is what hands
it to a request that asks for it.

The converter is deliberately small and predictable rather than clever. It keeps the
document's structure - headings, paragraphs, lists, tables, quotes, code, links and
images - and drops what carries no meaning in text: scripts, styles, the SVG sprite,
and the chrome of nav and footer that repeats on every page.
"""
from html import unescape
from html.parser import HTMLParser
from urllib.parse import urlsplit

VOID = {'br', 'img', 'hr', 'meta', 'link', 'input', 'source', 'area', 'base', 'col', 'embed', 'param', 'track', 'wbr'}
DROP = {'script', 'style', 'noscript', 'svg', 'template', 'head'}
BLOCK = {'p', 'div', 'section', 'article', 'header', 'footer', 'main', 'aside', 'figure',
         'figcaption', 'details', 'summary', 'dl', 'dt', 'dd', 'form', 'fieldset'}
HEADINGS = {'h1': 1, 'h2': 2, 'h3': 3, 'h4': 4, 'h5': 5, 'h6': 6}


class Node:
    __slots__ = ('tag', 'attrs', 'children')

    def __init__(self, tag, attrs=None):
        self.tag = tag
        self.attrs = dict(attrs or [])
        self.children = []


class _Tree(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node('#root')
        self.stack = [self.root]

    def handle_starttag(self, tag, attrs):
        node = Node(tag, attrs)
        self.stack[-1].children.append(node)
        if tag not in VOID:
            self.stack.append(node)

    def handle_startendtag(self, tag, attrs):
        self.stack[-1].children.append(Node(tag, attrs))

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, 0, -1):
            if self.stack[i].tag == tag:
                del self.stack[i:]
                return

    def handle_data(self, data):
        self.stack[-1].children.append(data)


def _clean(text):
    return ' '.join(unescape(text).split())


def _text(node):
    """All the text under a node, with inline markup flattened."""
    if isinstance(node, str):
        return _clean(node)
    if node.tag in DROP:
        return ''
    return ' '.join(_text(c) for c in node.children).strip()


def _inline(node, base, links):
    """Render a node as inline markdown."""
    if isinstance(node, str):
        return _clean(node)
    tag = node.tag
    if tag in DROP:
        return ''
    inner = lambda: ''.join(_inline(c, base, links) for c in node.children)
    if tag == 'a' and 'skip' in (node.attrs.get('class') or '').split():
        # The "skip to content" link the page puts before everything, which is a
        # keyboard aid in HTML and a first line of noise in text.
        return ''
    if tag == 'a' and node.attrs.get('href'):
        href = _absolute(node.attrs['href'], base)
        label = inner().strip() or href
        links.append(href)
        return '[%s](%s)' % (label, href)
    if tag == 'img':
        src = node.attrs.get('src')
        if not src:
            return ''
        alt = _clean(node.attrs.get('alt', ''))
        return '![%s](%s)' % (alt, _absolute(src, base))
    if tag in ('strong', 'b'):
        body = inner().strip()
        return '**%s**' % body if body else ''
    if tag in ('em', 'i'):
        body = inner().strip()
        return '*%s*' % body if body else ''
    if tag == 'code':
        body = inner().strip()
        return '`%s`' % body if body else ''
    if tag == 'br':
        return '  \n'
    return inner()


def _absolute(url, base):
    """Resolve a link against the page's own URL. `base` ends with a slash, as a page
    URL does, so a relative link resolves inside the page's directory and an absolute
    one against the origin - the first version of this resolved both against the page
    path and turned /customs/ links into /customs/customs/."""
    if not url or url.startswith(('http://', 'https://', 'mailto:', '#', 'data:', 'tel:')):
        return url
    parts = urlsplit(base)
    origin = '%s://%s' % (parts.scheme, parts.netloc)
    if url.startswith('/'):
        return origin + url
    return origin + parts.path + url if parts.path.endswith('/') else origin + parts.path.rsplit('/', 1)[0] + '/' + url


def _render_children(children, base, out, list_depth=0, ordered=False):
    for child in children:
        _render(child, base, out, list_depth)


def _render(node, base, out, list_depth=0):
    if isinstance(node, str):
        text = _clean(node)
        if text:
            out.append(text)
        return
    tag = node.tag
    if tag in DROP:
        return
    if tag == 'a' and 'skip' in (node.attrs.get('class') or '').split():
        return
    if tag in HEADINGS:
        body = _inline_join(node, base)
        if body:
            out.append('\n%s %s\n' % ('#' * HEADINGS[tag], body))
        return
    if tag == 'p':
        body = _inline_join(node, base)
        if body:
            out.append('\n%s\n' % body)
        return
    if tag in ('ul', 'ol'):
        out.append('\n')
        ordered = tag == 'ol'
        for i, item in enumerate([c for c in node.children if not isinstance(c, str) and c.tag == 'li']):
            marker = ('%d.' % (i + 1)) if ordered else '-'
            body = _inline_join(item, base)
            extra = []
            for sub in item.children:
                if not isinstance(sub, str) and sub.tag in ('ul', 'ol'):
                    _render(sub, base, extra, list_depth + 1)
            line = '%s%s %s' % ('  ' * list_depth, marker, body)
            out.append(line + '\n')
            for chunk in ''.join(extra).splitlines():
                if chunk.strip():
                    out.append('%s  %s\n' % ('  ' * list_depth, chunk.strip()))
        out.append('\n')
        return
    if tag == 'blockquote':
        body = _inline_join(node, base)
        if body:
            out.append('\n%s\n' % '\n'.join('> ' + line for line in body.splitlines()))
        return
    if tag == 'pre':
        body = _text(node)
        if body:
            out.append('\n```\n%s\n```\n' % body)
        return
    if tag == 'table':
        rows = []
        for tr in _find_all(node, 'tr'):
            cells = [_inline_join(c, base) for c in tr.children
                     if not isinstance(c, str) and c.tag in ('td', 'th')]
            if cells:
                rows.append(cells)
        if rows:
            width = max(len(r) for r in rows)
            out.append('\n')
            for i, row in enumerate(rows):
                padded = row + [''] * (width - len(row))
                out.append('| ' + ' | '.join(padded) + ' |\n')
                if i == 0:
                    out.append('|' + ' --- |' * width + '\n')
            out.append('\n')
        return
    if tag == 'hr':
        out.append('\n---\n')
        return
    if tag in ('nav', 'footer', 'header'):
        # The same links on every page; an agent reading one page does not need them
        # repeated in every document, and they are the bulk of the noise.
        return
    if tag in BLOCK:
        # A div that holds divs is a layout box, not a sentence: recurse so each of its
        # children becomes its own block. A div that holds only text and inline markup
        # is a paragraph, which is what most of this site's copy actually is.
        nested = any(not isinstance(c, str) and (c.tag in BLOCK or c.tag in HEADINGS or
                                                 c.tag in ('p', 'ul', 'ol', 'table', 'pre', 'blockquote', 'div'))
                     for c in node.children)
        if nested:
            _render_children(node.children, base, out)
        else:
            body = _inline_join(node, base)
            if body:
                out.append('\n%s\n' % body)
        return
    _render_children(node.children, base, out, list_depth)


def _find_all(node, tag):
    found = []
    for child in node.children:
        if isinstance(child, str):
            continue
        if child.tag == tag:
            found.append(child)
        else:
            found.extend(_find_all(child, tag))
    return found


def _inline_join(node, base):
    links = []
    parts = []
    for child in node.children:
        if not isinstance(child, str) and child.tag in ('ul', 'ol', 'table', 'pre', 'blockquote'):
            continue
        parts.append(_inline(child, base, links))
    return ' '.join(p for p in (x.strip() for x in parts) if p).strip()


def html_to_markdown(html, base, title=None):
    """Convert one page to markdown. `base` is the page's own URL, for relative links."""
    tree = _Tree()
    tree.feed(html)
    if title is None:
        found = _find_all(tree.root, 'title')
        title = _text(found[0]) if found else None
    body = None
    for node in _find_all(tree.root, 'body'):
        body = node
        break
    body = body or tree.root
    out = []
    if title:
        out.append('# %s\n' % title)
    _render_children(body.children, base, out)
    text = ''.join(out)
    lines = [line.rstrip() for line in text.splitlines()]
    cleaned = []
    blanks = 0
    for line in lines:
        if line.strip():
            blanks = 0
            cleaned.append(line)
        else:
            blanks += 1
            if blanks <= 1:
                cleaned.append('')
    return '\n'.join(cleaned).strip() + '\n'
