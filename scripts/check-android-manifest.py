"""Validate the Android source manifest before building any APK."""
from pathlib import Path
from xml.etree import ElementTree as ET

manifest = Path(__file__).resolve().parents[1] / "android/app/src/main/AndroidManifest.xml"
root = ET.parse(manifest).getroot()
app = root.find("application")
if app is None or app.get("{http://schemas.android.com/apk/res/android}allowBackup") != "false":
    raise SystemExit("Android manifest must explicitly disable app backup")
print("Android manifest XML valid; android:allowBackup is false.")
