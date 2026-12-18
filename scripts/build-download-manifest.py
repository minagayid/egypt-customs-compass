"""Write the download page's releases.json from the APKs that were just built.

The site reads it from /download/releases.json on its own origin, so the page can show a
version, a size and a SHA-256 without calling the GitHub API, which is rate limited by IP.

Usage: build-download-manifest.py <directory of apks> <output json> [version] [versionCode]
"""
import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path


def main():
    if len(sys.argv) < 3:
        sys.exit('usage: build-download-manifest.py <apk dir> <out.json> [version] [versionCode]')
    src = Path(sys.argv[1])
    out = Path(sys.argv[2])
    version = sys.argv[3] if len(sys.argv) > 3 else ''
    code = sys.argv[4] if len(sys.argv) > 4 else ''
    apps = {}
    for apk in sorted(src.glob('*.apk')):
        data = apk.read_bytes()
        apps[apk.stem] = {
            'file': apk.name,
            'bytes': len(data),
            'sha256': hashlib.sha256(data).hexdigest(),
            'version': version,
            'versionCode': int(code) if code.isdigit() else code,
        }
    if not apps:
        sys.exit('no APKs in %s' % src)
    doc = {
        'built': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
        'apps': apps,
    }
    out.write_text(json.dumps(doc, indent=2) + '\n', encoding='utf-8')
    print('releases.json: %d apps, %s' % (len(apps), doc['built']))


if __name__ == '__main__':
    main()
