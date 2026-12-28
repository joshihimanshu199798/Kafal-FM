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
const appBuildGradlePath = path.join(androidRoot, 'app', 'build.gradle');

if (!fs.existsSync(manifestPath)) {
  console.error(`Error: ${manifestPath} not found. Run "npx cap add android" first.`);
  process.exit(1);
}

// 1. Ensure AndroidManifest.xml declares permissions, deep link, and KafalPlaybackService
const requiredPermissions = [
  'android.permission.INTERNET',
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

if (!manifestXml.includes('.KafalPlaybackService')) {
  manifestXml = manifestXml.replace(
    /<\/application>/,
    `
        <!-- Clean-room Media3 foreground audio playback service -->
        <service
            android:name=".KafalPlaybackService"
            android:exported="true"
            android:foregroundServiceType="mediaPlayback">
            <intent-filter>
                <action android:name="androidx.media3.session.MediaSessionService" />
            </intent-filter>
        </service>
    </application>`
  );
}

fs.writeFileSync(manifestPath, manifestXml, 'utf8');
console.log('Verified AndroidManifest.xml permissions, kafalfm://callback deep link, and KafalPlaybackService.');

// 2. Ensure android/app/build.gradle includes AndroidX Media3 + Guava dependencies
if (fs.existsSync(appBuildGradlePath)) {
  let gradleContent = fs.readFileSync(appBuildGradlePath, 'utf8');
  if (!gradleContent.includes('androidx.media3:media3-exoplayer')) {
    const media3Block = `
    // AndroidX Media3 ExoPlayer & MediaSession foreground playback bridge
    def media3Version = "1.4.1"
    implementation "androidx.media3:media3-exoplayer:\${media3Version}"
    implementation "androidx.media3:media3-session:\${media3Version}"
    implementation "androidx.media3:media3-common:\${media3Version}"
    implementation "androidx.media3:media3-datasource:\${media3Version}"
    implementation "androidx.media3:media3-ui:\${media3Version}"
    implementation "com.google.guava:guava:33.2.1-android"
`;
    const depsRegex = /dependencies\s*\{/;
    if (depsRegex.test(gradleContent)) {
      gradleContent = gradleContent.replace(depsRegex, (match) => `${match}\n${media3Block}`);
      fs.writeFileSync(appBuildGradlePath, gradleContent, 'utf8');
      console.log('Injected Media3 ExoPlayer & MediaSession dependencies into android/app/build.gradle.');
    } else {
      console.warn('Warning: Could not find dependencies block in android/app/build.gradle.');
    }
  } else {
    console.log('Media3 dependencies already present in android/app/build.gradle.');
  }
} else {
  console.warn(`Warning: ${appBuildGradlePath} not found; skipped Media3 dependency injection.`);
}

// 3. Write BackgroundCapacitorWebView.java so Chromium WebView does not pause media or freeze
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

// 4. Override capacitor_bridge_layout_main.xml so BridgeActivity inflates BackgroundCapacitorWebView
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

// 5. Write clean-room KafalPlaybackService.java (Media3 MediaSessionService)
const playbackServiceJava = `package ${APP_PACKAGE};

import android.content.Intent;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.Player;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaSessionService;

/**
 * Clean-room Media3 foreground playback service for Kafal FM.
 */
public class KafalPlaybackService extends MediaSessionService {

    private ExoPlayer player;
    private MediaSession mediaSession;

    @Override
    public void onCreate() {
        super.onCreate();

        AudioAttributes audioAttributes = new AudioAttributes.Builder()
                .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
                .setUsage(C.USAGE_MEDIA)
                .build();

        player = new ExoPlayer.Builder(this)
                .setAudioAttributes(audioAttributes, true)
                .setHandleAudioBecomingNoisy(true)
                .setWakeMode(C.WAKE_MODE_NETWORK)
                .build();

        mediaSession = new MediaSession.Builder(this, player)
                .setId("kafal_fm_playback_session")
                .build();
    }

    @Nullable
    @Override
    public MediaSession onGetSession(@NonNull MediaSession.ControllerInfo controllerInfo) {
        return mediaSession;
    }

    @Override
    public void onTaskRemoved(@Nullable Intent rootIntent) {
        Player currentPlayer = mediaSession != null ? mediaSession.getPlayer() : null;
        if (currentPlayer == null || !currentPlayer.getPlayWhenReady() || currentPlayer.getMediaItemCount() == 0) {
            stopSelf();
        }
    }

    @Override
    public void onDestroy() {
        if (mediaSession != null) {
            mediaSession.getPlayer().release();
            mediaSession.release();
            mediaSession = null;
            player = null;
        } else if (player != null) {
            player.release();
            player = null;
        }
        super.onDestroy();
    }
}
`;
fs.writeFileSync(
  path.join(javaPackageDir, 'KafalPlaybackService.java'),
  playbackServiceJava,
  'utf8'
);
console.log('Generated KafalPlaybackService.java.');

// 6. Write clean-room KafalPlaybackPlugin.java (Capacitor 7 <-> Media3 bridge)
const playbackPluginJava = `package ${APP_PACKAGE};

import android.content.ComponentName;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.session.MediaController;
import androidx.media3.session.SessionToken;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.common.util.concurrent.ListenableFuture;

/**
 * Clean-room Capacitor bridge connecting Kafal FM's singleton JS audioEngine
 * to KafalPlaybackService (Media3 ExoPlayer + MediaSession).
 */
@CapacitorPlugin(name = "KafalPlayback")
public class KafalPlaybackPlugin extends Plugin {

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private ListenableFuture<MediaController> controllerFuture;
    private MediaController mediaController;
    private String activeTrackKey = "";
    private boolean listenerAttached = false;

    private final Player.Listener playerListener = new Player.Listener() {
        @Override
        public void onPlaybackStateChanged(int playbackState) {
            if (playbackState == Player.STATE_ENDED) {
                JSObject endedPayload = new JSObject();
                endedPayload.put("trackKey", activeTrackKey);
                notifyListeners("ended", endedPayload);
            }
            emitStateChange(mapState(playbackState, mediaController != null && mediaController.isPlaying()));
        }

        @Override
        public void onIsPlayingChanged(boolean isPlaying) {
            int state = mediaController != null ? mediaController.getPlaybackState() : Player.STATE_IDLE;
            emitStateChange(mapState(state, isPlaying));
        }

        @Override
        public void onPlayerError(@NonNull PlaybackException error) {
            JSObject payload = new JSObject();
            payload.put("trackKey", activeTrackKey);
            payload.put("message", error.getMessage() != null ? error.getMessage() : "Playback error");
            payload.put("code", error.errorCode);
            notifyListeners("error", payload);
        }
    };

    private String mapState(int playbackState, boolean isPlaying) {
        if (playbackState == Player.STATE_BUFFERING) return "buffering";
        if (playbackState == Player.STATE_ENDED) return "ended";
        if (playbackState == Player.STATE_IDLE) return "idle";
        return isPlaying ? "playing" : "paused";
    }

    private void emitStateChange(String state) {
        JSObject payload = new JSObject();
        payload.put("state", state);
        payload.put("trackKey", activeTrackKey);
        if (mediaController != null) {
            payload.put("positionMs", Math.max(0L, mediaController.getCurrentPosition()));
            long dur = mediaController.getDuration();
            if (dur > 0L) {
                payload.put("durationMs", dur);
            }
        }
        notifyListeners("stateChange", payload);
    }

    private void withController(Runnable onReady, PluginCall call) {
        if (mediaController != null) {
            mainHandler.post(onReady);
            return;
        }
        if (controllerFuture == null) {
            SessionToken token = new SessionToken(
                    getContext(),
                    new ComponentName(getContext(), KafalPlaybackService.class)
            );
            controllerFuture = new MediaController.Builder(getContext(), token).buildAsync();
        }
        controllerFuture.addListener(() -> {
            try {
                MediaController controller = controllerFuture.get();
                mediaController = controller;
                if (!listenerAttached) {
                    controller.addListener(playerListener);
                    listenerAttached = true;
                }
                onReady.run();
            } catch (Exception ex) {
                controllerFuture = null;
                if (call != null) {
                    call.reject("Unable to connect to KafalPlaybackService: " + ex.getMessage());
                }
            }
        }, ContextCompat.getMainExecutor(getContext()));
    }

    @PluginMethod
    public void playStream(PluginCall call) {
        String url = call.getString("url", "");
        String trackKey = call.getString("trackKey", "");
        String title = call.getString("title", "Kafal FM");
        String artist = call.getString("artist", "Unknown Artist");
        String album = call.getString("album", "");
        String artworkUrl = call.getString("artworkUrl", "");
        Long startPosObj = call.getLong("startPositionMs", 0L);
        long startPositionMs = startPosObj != null ? startPosObj : 0L;

        if (url == null || url.trim().isEmpty()) {
            call.reject("Missing stream URL");
            return;
        }

        withController(() -> {
            activeTrackKey = trackKey != null ? trackKey : "";

            MediaMetadata.Builder metadataBuilder = new MediaMetadata.Builder()
                    .setTitle(title)
                    .setArtist(artist)
                    .setAlbumTitle(album);
            if (artworkUrl != null && !artworkUrl.trim().isEmpty()) {
                metadataBuilder.setArtworkUri(Uri.parse(artworkUrl));
            }

            MediaItem mediaItem = new MediaItem.Builder()
                    .setMediaId(activeTrackKey)
                    .setUri(Uri.parse(url))
                    .setMediaMetadata(metadataBuilder.build())
                    .build();

            mediaController.setMediaItem(mediaItem, Math.max(0L, startPositionMs));
            mediaController.prepare();
            mediaController.play();
            call.resolve();
        }, call);
    }

    @PluginMethod
    public void pause(PluginCall call) {
        withController(() -> {
            mediaController.pause();
            call.resolve();
        }, call);
    }

    @PluginMethod
    public void resume(PluginCall call) {
        withController(() -> {
            mediaController.play();
            call.resolve();
        }, call);
    }

    @PluginMethod
    public void seekTo(PluginCall call) {
        Long posObj = call.getLong("positionMs", 0L);
        long positionMs = posObj != null ? posObj : 0L;
        withController(() -> {
            mediaController.seekTo(Math.max(0L, positionMs));
            call.resolve();
        }, call);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        withController(() -> {
            mediaController.stop();
            mediaController.clearMediaItems();
            activeTrackKey = "";
            call.resolve();
        }, call);
    }

    @Override
    protected void handleOnDestroy() {
        if (mediaController != null && listenerAttached) {
            mediaController.removeListener(playerListener);
            listenerAttached = false;
        }
        if (controllerFuture != null) {
            MediaController.releaseFuture(controllerFuture);
            controllerFuture = null;
        }
        mediaController = null;
        super.handleOnDestroy();
    }
}
`;
fs.writeFileSync(
  path.join(javaPackageDir, 'KafalPlaybackPlugin.java'),
  playbackPluginJava,
  'utf8'
);
console.log('Generated KafalPlaybackPlugin.java.');

// 7. Write MainActivity.java registering KafalPlaybackPlugin AND preserving WakeLock + WebView bridge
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
        registerPlugin(KafalPlaybackPlugin.class);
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
console.log('Generated MainActivity.java with KafalPlaybackPlugin registration and background WakeLock bridge.');
