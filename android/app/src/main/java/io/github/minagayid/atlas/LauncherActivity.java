package io.github.minagayid.atlas;

import android.net.Uri;

/**
 * The app has one Activity, and it is android-browser-helper's Trusted Web Activity
 * launcher: the project's page opens in the phone's own Chrome, full screen, no address bar
 * once the site's /.well-known/assetlinks.json names this package and signing certificate.
 *
 * <p>The only thing added here is ?app=<key> on the first URL. The site reads it, hides the
 * cross-project navigation, and remembers it for the session, so an app feels like one
 * product instead of a window onto a hub of six.
 */
public class LauncherActivity extends com.google.androidbrowserhelper.trusted.LauncherActivity {

    @Override
    protected Uri getLaunchingUrl() {
        Uri uri = super.getLaunchingUrl();
        return uri.buildUpon()
                .appendQueryParameter("app", getString(R.string.appKey))
                .build();
    }
}
