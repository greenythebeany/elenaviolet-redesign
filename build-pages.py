"""Build the GitHub Pages copy of site/ into dist/.

The site uses root paths (/static/..., /music) because it is served from the
domain root locally. A project Pages site lives under /<repo>/, so every root
path gets that prefix here; site/ itself stays unchanged for serve.py.

Also, for the published preview only:
  - noindex meta + robots.txt, so search engines do not list it next to the
    official site;
  - a small "redesign concept" label, so nobody mistakes it for the real site;
  - 404.html = the music page, so /music/<slug> deep links still open.

Usage: python build-pages.py [base]   (default base: /elenaviolet-redesign)
"""
import hashlib
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).parent
SRC, OUT = ROOT / 'site', ROOT / 'dist'
BASE = (sys.argv[1] if len(sys.argv) > 1 else '/elenaviolet-redesign').rstrip('/')

PATHS = re.compile(r'''(?<=["'(=\s])/(static|uploads|music|shop)(?=[/"'?)\s])''')
HOME = re.compile(r'''href=(["'])/\1''')

HEAD_EXTRA = '<meta name="robots" content="noindex, nofollow">\n'
LABEL = (
    '<div style="position:fixed;left:12px;bottom:12px;z-index:70;padding:6px 12px;'
    'border-radius:999px;background:rgba(30,8,40,.55);color:#fff;'
    'font:600 11px/1.2 Inter,system-ui,sans-serif;letter-spacing:.04em;'
    'backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);pointer-events:none">'
    'Redesign concept &middot; not the official site</div>\n'
)


def fix(text):
    text = PATHS.sub(lambda m: BASE + '/' + m.group(1), text)
    return HOME.sub(lambda m: 'href=' + m.group(1) + BASE + '/' + m.group(1), text)


def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    shutil.copytree(SRC, OUT)

    for f in OUT.rglob('*'):
        if f.suffix not in ('.html', '.css', '.js'):
            continue
        t = fix(f.read_text(encoding='utf-8'))
        if f.name == 'cd.js':
            t = t.replace(r'/^\/music\/', '/^' + BASE.replace('/', r'\/') + r'\/music\/')
        if f.name == 'popup.js':
            t = t.replace("var MUSIC_PATH = '/music';", "var MUSIC_PATH = '" + BASE + "/music';")
        if f.suffix == '.html':
            t = t.replace('<meta charset="utf-8">\n', '<meta charset="utf-8">\n' + HEAD_EXTRA, 1)
            t = t.replace('</body>', LABEL + '</body>', 1)
        f.write_text(t, encoding='utf-8')

    # cache-bust: Pages caches files for 10 minutes, so give every css/js link
    # a version from its content; a changed file gets a new URL at once
    ref = re.compile(re.escape(BASE) + r'''/(static/[^"'?]+\.(?:css|js))(?:\?v=[^"']*)?''')
    def stamp(m):
        f = OUT / m.group(1)
        v = hashlib.sha1(f.read_bytes()).hexdigest()[:10] if f.exists() else 'x'
        return BASE + '/' + m.group(1) + '?v=' + v
    for f in OUT.rglob('*.html'):
        f.write_text(ref.sub(stamp, f.read_text(encoding='utf-8')), encoding='utf-8')

    shutil.copy(OUT / 'music' / 'index.html', OUT / '404.html')
    (OUT / 'robots.txt').write_text('User-agent: *\nDisallow: /\n', encoding='utf-8')
    (OUT / '.nojekyll').write_text('', encoding='utf-8')
    print('built', OUT, 'base', BASE)


if __name__ == '__main__':
    main()
