"""Put freshly built, signed APKs where the site serves them, and make the signer record true.

Run after `gradlew assembleRelease`. For each flavor in android/apps.json it takes the built
APK, replaces the copy the site serves, and rewrites the three records that must agree with it:
site/install/releases.json (filename, version, bytes, sha256), site/install/signer.json (the
certificate actually inside the file) and, through the build, /.well-known/assetlinks.json.

Why this exists as a script and not four shell lines: on 22 December the site served five APKs
signed with a certificate whose key is gone, while the record beside them named that certificate
as the one to trust. A build that replaces the APK and not the record publishes a download the
site misstates, which is worse than publishing nothing. This reads the fingerprint out of the
APK it just copied rather than accepting one on the command line.

Usage: python3 scripts/collect-apks.py --build-dir android/app/build/outputs/apk \
           --site site/install --version 0.3-review --version-code 3
"""
import argparse
import hashlib
import os
import json
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def apk_for(build_dir, flavor):
    """Gradle names the folder after the flavor and the build type, and has changed case before."""
    for candidate in (build_dir / flavor / 'release', build_dir / (flavor + 'Release'), build_dir / flavor):
        if candidate.is_dir():
            found = sorted(candidate.glob('*.apk'))
            if found:
                return found[0]
    return None


def _from_apksigner(apk_path):
    """The signer's subject and SHA-256 fingerprint, as apksigner reports them.

    Android 7 and later sign with APK Signature Scheme v2/v3, which lives in the signing block
    between the entries and the central directory and does NOT write META-INF/<alias>.RSA. A build
    that signs v2-only therefore looks unsigned to anyone reading META-INF, which is exactly how
    the first run of this workflow failed: the collector refused a signed APK as unsigned.
    """
    exe = shutil.which('apksigner')
    if not exe:
        sdk = os.environ.get('ANDROID_HOME') or os.environ.get('ANDROID_SDK_ROOT')
        if sdk:
            for build_tools in sorted(Path(sdk, 'build-tools').glob('*'), reverse=True):
                candidate = build_tools / 'apksigner'
                if candidate.exists():
                    exe = str(candidate)
                    break
    if not exe:
        return None
    out = subprocess.run([exe, 'verify', '--print-certs', str(apk_path)],
                         capture_output=True, text=True)
    if out.returncode != 0:
        return None
    digest = re.search(r'certificate SHA-256 digest:\s*([0-9a-fA-F]{64})', out.stdout)
    dn = re.search(r'certificate DN:\s*(.+)', out.stdout)
    if not digest or not dn:
        return None
    hexdigits = digest.group(1).upper()
    fingerprint = ':'.join(hexdigits[i:i + 2] for i in range(0, len(hexdigits), 2))
    return dn.group(1).strip(), fingerprint


def certificate(apk_path):
    """The signer's subject and SHA-256 fingerprint, read from the APK itself."""
    found = _from_apksigner(apk_path)
    if found:
        return found
    with zipfile.ZipFile(apk_path) as z:
        blocks = [n for n in z.namelist()
                  if n.startswith('META-INF/') and n.upper().endswith(('.RSA', '.DSA', '.EC'))]
        if not blocks:
            raise SystemExit('%s carries no signature block: refusing to publish an unsigned build'
                             % apk_path)
        if len(blocks) > 1:
            raise SystemExit('%s carries %d signature blocks: refusing to guess which one signs it'
                             % (apk_path, len(blocks)))
        with tempfile.NamedTemporaryFile(suffix='.der') as tmp:
            tmp.write(z.read(blocks[0]))
            tmp.flush()
            certs = subprocess.run(['openssl', 'pkcs7', '-inform', 'DER', '-in', tmp.name,
                                    '-print_certs', '-outform', 'PEM'],
                                   capture_output=True, text=True)
            if certs.returncode != 0:
                raise SystemExit('could not read the signature block in %s: %s'
                                 % (apk_path, certs.stderr.strip()[:200]))
            info = subprocess.run(['openssl', 'x509', '-noout', '-subject', '-fingerprint', '-sha256'],
                                  input=certs.stdout, capture_output=True, text=True)
            if info.returncode != 0:
                raise SystemExit('could not read the certificate in %s' % apk_path)
    subject = re.search(r'subject=\s*(.+)', info.stdout)
    fingerprint = re.search(r'Fingerprint=((?:[0-9A-F]{2}:){31}[0-9A-F]{2})', info.stdout)
    if not subject or not fingerprint:
        raise SystemExit('certificate in %s did not yield a subject and a SHA-256 fingerprint'
                         % apk_path)
    return subject.group(1).strip(), fingerprint.group(1)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--build-dir', default='android/app/build/outputs/apk')
    parser.add_argument('--site', default='site/install')
    parser.add_argument('--version', required=True)
    parser.add_argument('--version-code', required=True, type=int)
    parser.add_argument('--flavors', nargs='*', help='default: every app android/apps.json names')
    args = parser.parse_args()

    sys.path.insert(0, str(ROOT / 'scripts'))
    from importlib import import_module
    published = import_module('build-install').APPS
    apps = json.loads((ROOT / 'android' / 'apps.json').read_text())
    flavors = args.flavors or [a['key'] for a in apps]
    site = Path(args.site) if Path(args.site).is_absolute() else ROOT / args.site
    releases_path = site / 'releases.json'
    signer_path = site / 'signer.json'
    releases = json.loads(releases_path.read_text())
    build_dir = Path(args.build_dir) if Path(args.build_dir).is_absolute() else ROOT / args.build_dir

    fingerprints = {}
    rows = {}
    for flavor in flavors:
        if flavor not in published:
            print('skip %s: build-install.APPS has no published file for it' % flavor)
            continue
        apk = apk_for(build_dir, flavor)
        if apk is None:
            raise SystemExit('no APK built for %s under %s' % (flavor, build_dir))
        subject, fingerprint = certificate(apk)
        fingerprints[fingerprint] = subject
        data = apk.read_bytes()
        target = site / 'apk' / published[flavor][1]
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(apk, target)
        rows[flavor] = {'filename': published[flavor][1], 'version': args.version,
                        'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()}
        print('%-11s %-28s %7d bytes  %s' % (flavor, target.name, len(data), rows[flavor]['sha256'][:16]))

    if not rows:
        raise SystemExit('nothing collected: refusing to write an empty release record')
    if len(fingerprints) > 1:
        raise SystemExit('the built APKs carry %d different certificates: %s'
                         % (len(fingerprints), sorted(fingerprints)))
    fingerprint, subject = next(iter(fingerprints.items()))

    try:
        site_name = site.relative_to(ROOT).as_posix()
    except ValueError:
        site_name = str(site)

    releases.update(rows)
    releases_path.write_text(json.dumps(releases, indent=2, ensure_ascii=False) + '\n')
    signer_path.write_text(json.dumps({
        'subject': subject,
        'sha256': fingerprint,
        'source': 'read out of each APK this run copied into %s, by scripts/collect-apks.py: '
                  'apksigner when it is available (it reads v1, v2 and v3 signatures), otherwise '
                  'the META-INF/*.RSA block of a v1-signed build' % site_name,
        'note': 'The Digital Asset Links file is generated from this fingerprint, so the site claims exactly '
                'the signer the APKs it serves were signed with. This file is written by the same run that '
                'writes the APKs, so the two cannot drift.',
    }, indent=2, ensure_ascii=False) + '\n')
    print('signer %s  %s' % (fingerprint, subject))
    print('wrote %s and %s' % (releases_path, signer_path))


if __name__ == '__main__':
    main()
