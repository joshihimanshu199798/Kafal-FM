import fs from 'node:fs';
import path from 'node:path';

const APP_PACKAGE = 'com.joshihimanshu199798.kafalfm';
const PACKAGE_REL_PATH = APP_PACKAGE.replace(/\./g, '/');

const androidRoot = path.resolve(process.cwd(), 'android');
const javaPackageDir = path.join(
  androidRoot,
  'app',
  'src',
  'main',
  'java',
  PACKAGE_REL_PATH
);
const layoutDir = path.join(
  androidRoot,
  'app',
  'src',
  'main',
  'res',
  'layout'
);
const manifestPath = path.join(
  androidRoot,
  'app',
  'src',
  'main',
  'AndroidManifest.xml'
);

if (!fs.existsSync(manifestPath)) {
  console.error(`Error: ${manifestPath} not found. Run "npx cap add android" first.`);
  process.exit(1);
}

// 1. Ensure AndroidManifest.xml declares all background playback & notification permissions
const requiredPermissions = [
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
  'android.permission.WAKE_LOCK',
  'android.permission.POST_NOTIFICATIONS',
];

let manifestXml = fs.readFileSync(manifestPath, 'utf8');
for (const perm of requiredPermissions) {
  if (!manifestXml.includes(perm)) {
    manifestXml = manifestXml.replace(
      /<application\b/,
      `    <uses-permission android:name="${perm}" />\n\n    <application`
    );
  }
}
if (!manifestXml.includes('android:scheme="kafalfm"')) {
  manifestXml = manifestXml.replace(
    /<\/activity>/,
    `            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="kafalfm" android:host="callback" />
            </intent-filter>
        </activity>`
  );
}
fs.writeFileSync(manifestPath, manifestXml, 'utf8');
console.log('Verified AndroidManifest.xml background playback permissions and kafalfm://callback deep link.');

// 2. Write BackgroundCapacitorWebView.java so Chromium WebView does not pause media or freeze
//    YouTube/HTML5 audio playback when the user minimizes Kafal FM or locks the screen.
fs.mkdirSync(javaPackageDir, { recursive: true });
const webViewJava = `package ${APP_PACKAGE};

import android.content.Context;
import android.util.AttributeSet;
import android.view.View;
import com.getcapacitor.CapacitorWebView;

public class BackgroundCapacitorWebView extends CapacitorWebView {

    private volatile boolean keepAliveInBackground = false;

    public BackgroundCapacitorWebView(Context context, AttributeSet attrs) {
        super(context, attrs);
    }

    public void setKeepAliveInBackground(boolean enabled) {
        this.keepAliveInBackground = enabled;
        if (enabled) {
            post(() -> {
                try {
                    super.onWindowVisibilityChanged(View.VISIBLE);
                    super.onResume();
                    resumeTimers();
                } catch (Throwable ignored) {
                    // Safe guard during early init or teardown
                }
            });
        }
    }

    @Override
    protected void onWindowVisibilityChanged(int visibility) {
        if (keepAliveInBackground && (visibility == View.GONE || visibility == View.INVISIBLE)) {
            super.onWindowVisibilityChanged(View.VISIBLE);
            return;
        }
        super.onWindowVisibilityChanged(visibility);
    }

    @Override
    public void onPause() {
        if (keepAliveInBackground) {
            return;
        }
        super.onPause();
    }
}
`;
fs.writeFileSync(
  path.join(javaPackageDir, 'BackgroundCapacitorWebView.java'),
  webViewJava,
  'utf8'
);
console.log('Generated BackgroundCapacitorWebView.java.');

// 3. Override capacitor_bridge_layout_main.xml so BridgeActivity inflates BackgroundCapacitorWebView
fs.mkdirSync(layoutDir, { recursive: true });
const bridgeLayoutXml = `<?xml version="1.0" encoding="utf-8"?>
<androidx.coordinatorlayout.widget.CoordinatorLayout xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto"
    xmlns:tools="http://schemas.android.com/tools"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    tools:context="com.getcapacitor.BridgeActivity"
    >

    <${APP_PACKAGE}.BackgroundCapacitorWebView
        android:id="@+id/webview"
        android:layout_width="fill_parent"
        android:layout_height="fill_parent" />

</androidx.coordinatorlayout.widget.CoordinatorLayout>
`;
fs.writeFileSync(
  path.join(layoutDir, 'capacitor_bridge_layout_main.xml'),
  bridgeLayoutXml,
  'utf8'
);
console.log('Generated capacitor_bridge_layout_main.xml override.');

// 4. Write MainActivity.java with native WakeLock, POST_NOTIFICATIONS request (Android 13+),
//    autoplay permission, and KafalAndroidAudio JS bridge for battery-safe background play.
const mainActivityJava = `package ${APP_PACKAGE};

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private static final int REQ_POST_NOTIFICATIONS = 10042;
    private static final long WAKE_LOCK_TIMEOUT_MS = 4L * 60L * 60L * 1000L; // 4h safety cap

    private volatile boolean backgroundPlaybackActive = false;
    private PowerManager.WakeLock playbackWakeLock;

    private final class KafalAndroidAudioBridge {
        @JavascriptInterface
        public void setBackgroundPlaybackActive(final boolean active) {
            backgroundPlaybackActive = active;
            runOnUiThread(() -> applyBackgroundPlaybackState(active));
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (
                ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) !=
                PackageManager.PERMISSION_GRANTED
            ) {
                ActivityCompat.requestPermissions(
                    this,
                    new String[] { Manifest.permission.POST_NOTIFICATIONS },
                    REQ_POST_NOTIFICATIONS
                );
            }
        }

        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.getSettings().setMediaPlaybackRequiresUserGesture(false);
            webView.addJavascriptInterface(new KafalAndroidAudioBridge(), "KafalAndroidAudio");
        }
    }

    private void applyBackgroundPlaybackState(boolean active) {
        if (getBridge() != null && getBridge().getWebView() instanceof BackgroundCapacitorWebView) {
            BackgroundCapacitorWebView bgWebView = (BackgroundCapacitorWebView) getBridge().getWebView();
            bgWebView.setKeepAliveInBackground(active);
        }

        if (active) {
            acquirePlaybackWakeLock();
        } else {
            releasePlaybackWakeLock();
        }
    }

    private synchronized void acquirePlaybackWakeLock() {
        try {
            if (playbackWakeLock == null) {
                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                if (pm != null) {
                    playbackWakeLock = pm.newWakeLock(
                        PowerManager.PARTIAL_WAKE_LOCK,
                        "KafalFM:BackgroundPlayback"
                    );
                    playbackWakeLock.setReferenceCounted(false);
                }
            }
            if (playbackWakeLock != null) {
                playbackWakeLock.acquire(WAKE_LOCK_TIMEOUT_MS);
            }
        } catch (Throwable ignored) {
            // WakeLock unavailable on restricted OEM profiles
        }
    }

    private synchronized void releasePlaybackWakeLock() {
        try {
            if (playbackWakeLock != null && playbackWakeLock.isHeld()) {
                playbackWakeLock.release();
            }
        } catch (Throwable ignored) {
            // Ignore double-release
        }
    }

    @Override
    public void onPause() {
        super.onPause();
        if (backgroundPlaybackActive && getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.onResume();
            webView.resumeTimers();
        }
    }

    @Override
    public void onStop() {
        super.onStop();
        if (backgroundPlaybackActive && getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.onResume();
            webView.resumeTimers();
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().resumeTimers();
        }
    }

    @Override
    public void onDestroy() {
        backgroundPlaybackActive = false;
        applyBackgroundPlaybackState(false);
        super.onDestroy();
    }
}
`;
fs.writeFileSync(
  path.join(javaPackageDir, 'MainActivity.java'),
  mainActivityJava,
  'utf8'
);
console.log('Generated MainActivity.java with native background playback WakeLock & WebView bridge.');
