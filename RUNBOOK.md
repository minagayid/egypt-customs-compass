# Runbook: six Android apps, built by the repo

Read this once, then work down it in order. Nothing here needs an Android SDK on your
machine: the build runs in GitHub Actions. The only local tool you need is `keytool` and
`base64`, which come with any JDK.

Total: 27 new files (12 of them icons), 2 edits to existing files, 4 repository secrets.

---

## 0. Before you start: the token needs the `workflow` scope

This adds a file under `.github/workflows/`. A GitHub token without the **workflow** scope
is refused for that path, and the push fails halfway with a permissions error. Check the
token before you start, not after.

```bash
curl -s -H "Authorization: Bearer $TOKEN" https://api.github.com/user \
  | grep -i x-oauth-scopes
```

You want `workflow` in that list (or a fine-grained token with **Workflows: write** and
**Contents: write** on this repository).

---

## 1. Create these files, at these exact paths

Everything is in the attached `atlas-android-bundle.tar.gz`. Extract it at the root of the
repository (`egypt-customs-compass`) and the paths below are already correct:

```bash
tar xzf atlas-android-bundle.tar.gz -C /path/to/egypt-customs-compass
```

That creates:

| Path | What it is |
| --- | --- |
| `android/apps.json` | The six apps. Package id, name, path, colour. The single source of truth. |
| `android/settings.gradle` | Gradle settings |
| `android/build.gradle` | Android Gradle plugin 8.9.1 |
| `android/gradle.properties` | Build flags |
| `android/app/build.gradle` | One module, six product flavors, signing from the environment |
| `android/app/src/main/AndroidManifest.xml` | The app: one Trusted Web Activity launcher |
| `android/app/src/main/java/io/github/minagayid/atlas/LauncherActivity.java` | Adds `?app=<key>` to the first URL |
| `android/app/src/main/res/values/strings.xml` | The site the app belongs to |
| `android/app/src/main/res/xml/filepaths.xml` | Splash screen file provider |
| `android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml` | Adaptive icon |
| `android/icons/<six>/mipmap-xxxhdpi/ic_launcher.png` | 512px icon per app (12 files) |
| `android/icons/<six>/mipmap-xxxhdpi/ic_maskable.png` | The same, inside Android's crop |
| `android/README.md` | Reference: signing, the failure mode, the constraints |
| `scripts/build-atlas-apps.py` | Manifests, icons, the download page, the in-app switch |
| `scripts/build-assetlinks.py` | Writes `assetlinks.json` from the signing certificate |
| `scripts/build-download-manifest.py` | Writes `releases.json` from the APKs |

The `<six>` directories are `innovator`, `genopedia`, `homzdoctor`, `procad`, `customs`,
`dentaloop`.

---

## 2. Two edits to existing files

### 2a. `scripts/build-atlas.py`: add three lines

Find this line (there is exactly one):

```python
    pages = make_pages(root)
```

Put this directly under it:

```python

    # The Android apps: a manifest and an icon per project, the download page, and the
    # switch that hides the cross-project navigation inside an app. One module owns it.
    pages.update(import_module('build-atlas-apps').make_app_pages(
        root, pages, import_module('build-atlas-pages')))
```

`import_module` is already imported at the top of that file, so nothing else changes.

### 2b. `.github/workflows/demo-checks.yml`: add one job, change two lines

**i.** Paste the whole `apk:` job from `apply/demo-checks-additions.yml` (in the bundle)
immediately **before** the line `publish:`. It is indented at four spaces, level with
`test:` and `publish:`.

**ii.** In the `publish:` job, change:

```yaml
    needs: test
```

to:

```yaml
    needs: [test, apk]
```

**iii.** In the same `publish:` job, change its `if:` line to start with the two guards
below. Leave the rest of that line exactly as it is:

```yaml
    if: always() && needs.test.result == 'success' && (github.event_name == 'push' && github.ref == 'refs/heads/main') || (github.event_name == 'workflow_dispatch' && (github.event.inputs.project != '' || github.event.inputs.preview_branch != ''))
```

`always()` is what stops a failed APK build from blocking a site deploy. The site is more
important than the apps, and a red run already tells you the apps failed.

**iv.** Paste the two steps from `apply/demo-checks-additions.yml` under the heading
"steps for the publish job" into the `publish:` job's step list, immediately **after** the
step named `Build the public bundle from this commit` and **before** the step named
`Install function dependencies`. Order matters: they need `dist/` to exist.

---

## 3. The signing key: three commands, four secrets

Run this once, on your own machine, and never again:

```bash
keytool -genkeypair -v \
  -keystore atlas-release.jks \
  -alias atlas \
  -keyalg RSA -keysize 4096 -validity 10000 \
  -dname "CN=Atlas Workbench, O=Atlas Workbench, C=EG"

base64 -w0 atlas-release.jks > atlas-release.b64     # Linux
base64 -i atlas-release.jks -o atlas-release.b64     # macOS
```

Then, in the repository: **Settings → Secrets and variables → Actions → New repository
secret**, four times:

| Secret | Value |
| --- | --- |
| `ATLAS_KEYSTORE_B64` | the entire contents of `atlas-release.b64`, one line |
| `ATLAS_KEYSTORE_PASSWORD` | the password you typed at the keytool prompt |
| `ATLAS_KEY_ALIAS` | `atlas` |
| `ATLAS_KEY_PASSWORD` | the same value as `ATLAS_KEYSTORE_PASSWORD` |

The last one repeats on purpose: a PKCS12 keystore, which is what modern `keytool`
creates, requires the key password to equal the store password. Different values fail with
`Cannot recover key`.

**What must never appear in a workflow log.** The keystore, its base64, or either
password. This repository is public: a keystore printed in a log is a published signing
key, and anyone could then sign an update that Android would install over yours. The
workflow decodes the secret straight into a file in `$RUNNER_TEMP` and passes only the
path; do not add an `echo` of any of these values while debugging. If one does leak, the
key is burnt: generate a new one, and every installed app has to be replaced with a new
package id, because Android will not accept an update signed by a different key.

Keep `atlas-release.jks` and its password in your own password manager as well. The
Actions secret is the durable copy for the build, but it is write-only: nobody, including
you, can read it back out.

---

## 4. Push and watch

```bash
git add android scripts .github
git commit -m "Android: six Trusted Web Activity apps, built and published by the workflow"
git push origin main
```

A push to `main` runs the existing checks, then `apk`, then `publish`. The `apk` job is the
slow one on the first run, because Gradle downloads its dependencies: expect 6 to 10
minutes, and about 3 minutes after that.

---

## 5. If the first run fails

It is the first time this has ever run, so here is what will most likely be wrong.

**`ATLAS_KEYSTORE_B64 is not set`.** The secrets are missing, or named differently. Secret
names are case sensitive. Check Settings → Secrets and variables → Actions.

**`Cannot recover key`, `keystore password was incorrect`, or `base64: invalid input`.**
Either the two passwords differ (they must be identical for PKCS12), or the base64 got
line-wrapped on the way in. Re-create the file with `base64 -w0` and paste it as a single
line.

**`Could not find com.android.tools.build:gradle:8.9.1`, or a download error.**
Transient. Re-run the job. The version is pinned deliberately: do not "fix" it by bumping
the plugin.

**`SDK location not found`.** The runner normally has `ANDROID_HOME` set. If it does not,
add this step before the build:
`run: echo "sdk.dir=$ANDROID_HOME" > android/local.properties`

**`resource mipmap/ic_maskable not found`.** An app directory under `android/icons/` is
missing its two PNGs, or its name does not match its `key` in `android/apps.json`.

**The APKs build but `publish` shows a warning about no APKs.** The artifact download
failed. The site still deployed; the download page is pointing at the GitHub release
instead, which is the intended fallback. Re-run once.

---

## 6. How to check it worked

1. The Actions run is green, and the step named `Check every app is signed, and collect
   them` printed six names with sizes around 3.6 MB.
2. `https://github.com/minagayid/egypt-customs-compass/releases/tag/apk-latest` exists and
   carries six `.apk` files.
3. `https://atlasworkbench.pages.dev/download/` lists six apps. The buttons download
   `innovator.apk` and so on from the site itself, and each shows a version and a size once
   `releases.json` is next to it.
4. `https://atlasworkbench.pages.dev/.well-known/assetlinks.json` returns JSON with six
   package names and one certificate fingerprint.
5. On a real phone: download one, allow the install when Android warns, open it. The
   project opens full screen with no address bar. If the address bar is there on the first
   launch, give Play Services a few minutes, close and reopen: link verification is not
   instant.

---

## 7. What happens on later pushes

Every push to `main` rebuilds the six apps, bumps `versionCode` to the run number, replaces
the six files on the `apk-latest` release, and republishes `/download/` with them. Nobody
has to touch the version by hand, and a download link never points at a build that is gone.

A change to a page reaches the apps without any rebuild at all, because the apps open the
live site. The APK only changes when the wrapper, an icon or a package id changes.

---

## 8. What this does not do

- **No offline use.** The apps are the site in an app window: no network, browser error
  page. The download page says so in one line, in every language.
- **No Play Store.** Play charges 25 dollars, needs 12 testers opted in for 14 days before
  a new personal account can publish, and its repetitive-content rule names exactly this
  shape: several small apps with the same function should be one app. Direct download has
  none of that, and the cost is the unknown-sources warning the person has to accept.
- **No silent updates.** Android always asks before installing a new APK.
- **No native code.** There is no Android UI beyond the splash screen, because there is no
  native UI to write. It is a web app in a proper app shell.

## 9. Clone setup: the one merge driver

One file in this repository is derived data and gets merged by regenerating it instead of by
merging two sets of lines: `tests/fixtures/homz-sentence-levels.json`, the sentence-corpus
snapshot. Every lane whose patch touches a HomzDoctor test used to conflict on it, and the recipe
was rediscovered three times on 25 December.

Run this once per clone, from the repository root:

```
git config merge.homz-corpus.driver 'node scripts/homz-corpus-snapshot.mjs %A'
```

`.gitattributes` already names the driver, so after that line a `git am -3`, a rebase or a merge
rebuilds the snapshot from the already-merged test files. The driver refuses, and says which file
it could not read, rather than writing a partial snapshot - a corpus that cannot be read must not
become a new baseline.

CI does not run the driver: it runs `node --test` against the committed file, which is the point.
If the snapshot is wrong, the corpus test fails there.

## 10. Every served read is cache-busted, and the page's token is the second identity

On 25 December a plain read of `/version.json` returned build f50ba328 while the site was serving
a53496f1: the manifest was cached. A stale identity is worse than no identity, because it looks
like a fact.

So a served read carries a unique query parameter (`?cb=<milliseconds>`) and never trusts the
default cache path, and a served claim names **both** identities:

- the commit, build, functions and bundle from the cache-busted `/version.json`;
- the `?v=` build token on the page's own script URLs, read out of the HTML the reader was served.

When the two disagree, the token is what the reader actually ran. `scripts/verify-served-revision.py`
reads both after every publish, and fails when the page's token is not the build that was deployed.

## 11. version.json names the commit and the run, separately

`attributed_to` is the commit author - the person who wrote the change - and `attribution_source`
says where that came from: `commit author`, or `none` when there is no author line to name. It is
always the author, whichever path carried the build, because a field that means the author on one
deploy and the workflow actor on the next cannot be read.

`triggered_by` is the other fact and has its own field: the GitHub account that started the run, with
the event, and absent when the build was not a workflow run. `deployed_via` says how the build
arrived: the workflow run id and event. The old keys were `deployed_by` and
`deployed_by_source`, and the first reported the commit's committer while sounding like it named the
publisher - a label that said one thing and meant another.

The manifest and the page are not atomic. After a deploy the page's `?v=` token can lag the manifest
by up to about twenty seconds, so a single comparison of the two by hand can conclude that a good
publish failed. `scripts/verify-served-revision.py` polls the token inside its wait budget for that
reason.
