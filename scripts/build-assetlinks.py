"""Write /.well-known/assetlinks.json for the six Atlas apps.

Called from the Android job with the SHA-256 of the certificate that just signed the APKs,
so the file always names the key that actually signed the build in the same run. A
fingerprint typed into the repo by hand is how an app ends up showing an address bar.

apksigner prints the digest as 64 hex characters with no separators; Android's documentation
and Play Console show it colon separated. Both are accepted, and this writes the colon form
so it matches what anyone comparing it against Play Console will see.

Usage: build-assetlinks.py <sha256 fingerprint> <output path>
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def normalise(raw):
    """64 hex characters, colon separated, upper case."""
    digits = re.sub(r'[^0-9a-fA-F]', '', raw or '')
    if len(digits) != 64:
        raise SystemExit('that is not a SHA-256 certificate digest (%d hex characters): %r'
                         % (len(digits), raw))
    digits = digits.upper()
    return ':'.join(digits[i:i + 2] for i in range(0, 64, 2))


def main():
    if len(sys.argv) != 3:
        raise SystemExit('usage: build-assetlinks.py <sha256 fingerprint> <output path>')
    apps = json.loads((ROOT / 'android' / 'apps.json').read_text(encoding='utf-8'))
    fingerprint = normalise(sys.argv[1])
    doc = [{
        'relation': ['delegate_permission/common.handle_all_urls'],
        'target': {
            'namespace': 'android_app',
            'package_name': app['packageId'],
            'sha256_cert_fingerprints': [fingerprint],
        },
    } for app in apps]
    out = Path(sys.argv[2])
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(doc, indent=2) + '\n', encoding='utf-8')
    print('assetlinks.json: %d apps, certificate %s' % (len(doc), fingerprint))


if __name__ == '__main__':
    main()
