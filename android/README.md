# The six Android apps

Six apps, one module. Each is a **Trusted Web Activity**: it opens one project's page on
`https://atlasworkbench.pages.dev` in the phone's own Chrome, full screen, with a splash
screen in the project's colour and no address bar once the site vouches for the app.

That is worth saying plainly, because people notice: this is not a native app. There is no
Android UI beyond the splash screen. What it is, is a real installable package with its own
icon, its own sign-in and its own data, which is what was asked for, and it is the shape
that keeps file inputs, downloads and sign-in working, because those run in Chrome rather
than in a WebView we would have to shim.

## The six

| Key | App | Package id | Opens |
| --- | --- | --- | --- |
| `innovator` | Innovator | `io.github.minagayid.atlas.innovator` | `/innovator/` |
| `genopedia` | GenoPedia | `io.github.minagayid.atlas.genopedia` | `/genopedia/` |
| `homzdoctor` | HomzDoctor | `io.github.minagayid.atlas.homzdoctor` | `/homzdoctor/` |
| `procad` | ProCAD | `io.github.minagayid.atlas.procad` | `/procad/` |
| `customs` | Customs Compass | `io.github.minagayid.atlas.customs` | `/customs/` |
| `dentaloop` | DentaLoop | `io.github.minagayid.atlas.dentaloop` | `/dentaloop/` |

`apps.json` is the only place these are declared. The site reads it too, for the manifests,
the icons and the download page.

Package ids use the `io.github.<account>` form, which is the convention for a project owned
by that GitHub account and needs no domain of its own. **A package id can never change once
an app is installed**: a different id is a different app, and Android will not update
across it.

## Adding a seventh app

1. Add an entry to `apps.json`.
2. Add `icons/<key>/mipmap-xxxhdpi/ic_launcher.png` and `ic_maskable.png`, 512x512.
3. Nothing else. The flavor, the package id, the manifest, the site's manifest, the icon
   route, the download row and `assetlinks.json` all follow from the JSON.

## Signing

One keystore, one key (`atlas`), used by all six apps. The keystore is never in the repo:
the workflow decodes `ATLAS_KEYSTORE_B64` into the runner's temp directory and passes only
the path.

**The failure mode, written down because it should not live in anyone's memory.** If the
key is lost, every installed app is frozen at its last version: Android refuses an update
signed by a different key. The only recovery is a new package id, which means a new app in
the store listing of people's phones, and everyone uninstalls and reinstalls. If the
repository is deleted, the secret goes with it, and that is the same loss.

So: the Actions secret is the copy the build uses, and it survives as long as the
repository does. Keep the `.jks` and its password in a password manager as well. Do not
commit the keystore, and never print it, its base64 or its passwords in a workflow log:
this repository is public, so a printed keystore is a published signing key.

## Versioning

`versionCode` is `github.run_number`, which only ever goes up. `versionName` is
`1.0.<run_number>`. Both come from the environment, so a rebuild of the same commit still
gets a higher code, which is what Android needs to accept it as an update.

## Why the site is loaded live and not bundled into the APK

The pages are not copied into the APK, and that is a constraint, not a preference.

The clinician sign-in in this repo (`functions/api/homz/clinic/login.js`) issues a cookie
and refuses any request that is not same-origin with a 403. The pages also call `/api/*` on
their own origin. If the pages were bundled and served from a local origin inside the app,
every one of those calls would be cross-origin: sign-in would answer 403 and the session
cookie would not be sent. Bundling is only possible if the login half moves to
cross-origin tokens and CORS, which is a decision for whoever owns auth, not for the app
shell.

The upside of loading live: a change to a project is in the app on the next page load, with
no rebuild and no update prompt.

## The constraints the apps put on the auth work

1. Keep sessions same-origin, cookie, `SameSite=Lax`. No cross-origin token flow.
2. Email and password, or a magic link. A magic link opens in Chrome, and a Trusted Web
   Activity shares Chrome's cookie jar, so the person comes back to the app signed in.
   "Sign in with Google" also works here, because this runs in real Chrome; it would not
   work in a hand-made WebView.
3. Each app is its own package with its own browser storage, so signing into Customs does
   not sign the person into HomzDoctor. One shared sign-in across all six has to be a
   server-side decision, not something the app can add.
4. Nothing may depend on the address bar. It is not there.

## What the apps cannot do

- No offline use. No network, browser error page. The download page says so in one line.
- No push notifications.
- No silent updates: Android always asks before installing a new APK.
- No Chrome, no app. If the phone has no browser that supports Custom Tabs, the app falls
  back to `WebViewFallbackActivity`, which is a plain WebView and loses the features above.

## Why direct download and not Play

Play costs 25 dollars once, requires identity verification, and a new personal account
cannot publish to production until a closed test has had 12 testers opted in for 14 days.
Its spam policy forbids apps that are a webview of a site without the owner's permission,
and its repetitive-content rule says that several small apps with highly similar function
should be one app that aggregates the content, which is exactly six wrappers around one
site.

Direct download costs nothing and has no review. The price is that Android warns the person
about unknown sources, and the download page says that in plain words instead of letting it
surprise them.
