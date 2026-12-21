"""Verify each of the six builds with the Android SDK; the workflow uploads the
verified packages as artifacts, and nothing here prints a secret."""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
APPS = {a["packageId"]: a for a in json.loads((ROOT / "android/apps.json").read_text())}
KEYS = {"innovator", "genopedia", "homzdoctor", "procad", "customs", "dentaloop"}
assert set(APPS) == {"io.github.minagayid.atlas." + k for k in KEYS}
assert {a["key"] for a in APPS.values()} == KEYS
apk_root = ROOT / "android/app/build/outputs/apk"
paths = sorted(apk_root.rglob("*.apk"))
assert len(paths) == 6, "expected six APK files"
version_code = int(os.environ["ATLAS_VERSION_CODE"])
version_name = os.environ["ATLAS_VERSION_NAME"]
assert 1 <= version_code <= 2100000000
tool = Path(os.environ["ANDROID_HOME"]) / "build-tools/36.0.0"
mode = sys.argv[1]
assert mode in {"signed", "unsigned"}
manifest = {"commit": os.environ.get("GITHUB_SHA"), "run": os.environ.get("GITHUB_RUN_ID"),
            "mode": mode, "versionCode": version_code, "versionName": version_name,
            "deviceStatus": "not_installed", "apps": {}}
for apk in paths:
    with ZipFile(apk) as z:
        assert z.testzip() is None, f"unreadable APK: {apk.name}"
        names = set(z.namelist())
        assert {"AndroidManifest.xml", "classes.dex"} <= names
        abis = sorted({p.split("/")[1] for p in names if p.startswith("lib/") and p.endswith(".so")})
    badging = subprocess.run([tool/"aapt2", "dump", "badging", apk], capture_output=True, text=True)
    assert badging.returncode == 0, f"aapt2 rejected {apk.name}"
    package = re.search(r"^package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'", badging.stdout, re.M)
    assert package and package[1] in APPS
    assert int(package[2]) == version_code and package[3] == version_name
    def sdk_number(kind, labels):
        pattern = r"^[ \t]*(?:" + "|".join(labels) + r"):[ \t]*[\x22\x27]?(\d+)[\x22\x27]?[ \t]*\r?$"
        match = re.search(pattern, badging.stdout, re.M)
        if match:
            return int(match[1])
        cmdline = Path(os.environ["ANDROID_HOME"]) / "cmdline-tools"
        analyzers = [cmdline/"latest/bin/apkanalyzer", *sorted(cmdline.glob("*/bin/apkanalyzer"), reverse=True)]
        analyzer = next((a for a in analyzers if a.is_file()), None)
        if analyzer is not None:
            result = subprocess.run([analyzer, "manifest", kind+"-sdk", apk], capture_output=True, text=True)
            if result.returncode == 0 and result.stdout.strip().isdigit():
                return int(result.stdout)
        raise AssertionError(f"SDK metadata unreadable ({kind}): {apk.name}")
    min_sdk = sdk_number("min", ["sdkVersion", "minSdkVersion"])
    target_sdk = sdk_number("target", ["targetSdkVersion"])
    assert (min_sdk, target_sdk) == (24,36), (apk.name, min_sdk, target_sdk)
    app = APPS[package[1]]
    assert app["key"] not in manifest["apps"]
    signer = subprocess.run([tool/"apksigner", "verify", "--print-certs", apk], capture_output=True, text=True)
    cert = None
    if mode == "signed":
        assert signer.returncode == 0, f"invalid signature on {app['key']}"
        certs = re.findall(r"^Signer #\d+ certificate SHA-256 digest: ([0-9a-fA-F]{64})$", signer.stdout, re.M)
        expected = os.environ["EXPECTED_CERT"].replace(":", "").lower()
        assert len(certs) == 1 and certs[0].lower() == expected, (
            "the package is signed with a different certificate than the recorded one: "
            + certs[0] + " against " + expected)
        cert = certs[0].lower()
    else:
        assert signer.returncode != 0 and apk.name.endswith("-unsigned.apk")
    manifest["apps"][app["key"]] = {"packageId":package[1], "expectedStart":app["path"],
         "minSdk":24,"targetSdk":36,"abi":abis,"bytes":apk.stat().st_size,
         "sha256":hashlib.file_digest(apk.open("rb"),"sha256").hexdigest(),"certificateSha256":cert}
assert set(manifest["apps"]) == KEYS
result = ROOT / "android-qa/manifest.json"
result.parent.mkdir(exist_ok=True)
result.write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n")
print(f"Validated metadata for {len(manifest['apps'])} {mode} packages; no device test or publication.")
