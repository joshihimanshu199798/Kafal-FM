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

// 6b. Write lightweight read-only AudioDiagnosticsPlugin.java (no BLUETOOTH_CONNECT prompt, no hidden APIs)
const audioDiagnosticsPluginJava = `package ${APP_PACKAGE};

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/**
 * Lightweight read-only Capacitor plugin exposing active Android audio output
 * route, native mixer properties, supported sample rates, and live route changes.
 *
 * Strictly uses public AudioManager / AudioDeviceInfo APIs (API 26+) with no
 * hidden APIs, no root calls, and no BLUETOOTH_CONNECT runtime prompts.
 */
@CapacitorPlugin(name = "AudioDiagnostics")
public class AudioDiagnosticsPlugin extends Plugin {

    private static final String BT_CODEC_NOTE = "System Managed (Not exposed by Android)";
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private AudioManager audioManager;
    private boolean deviceCallbackRegistered = false;
    private boolean focusHeld = false;
    private AudioFocusRequest focusRequest = null;
    private volatile Integer lastTrackSampleRate = null;

    private final AudioManager.OnAudioFocusChangeListener focusChangeListener = focusChange -> {
        String state = "granted";
        String reason = "AUDIOFOCUS_GAIN";
        if (focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK) {
            state = "ducked";
            reason = "AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK";
        } else if (focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
            state = "lost_transient";
            reason = "AUDIOFOCUS_LOSS_TRANSIENT";
        } else if (focusChange == AudioManager.AUDIOFOCUS_LOSS) {
            state = "lost";
            reason = "AUDIOFOCUS_LOSS";
            focusHeld = false;
        }
        try {
            JSObject payload = new JSObject();
            payload.put("state", state);
            payload.put("rawFocusChange", focusChange);
            payload.put("reason", reason);
            payload.put("timestamp", isoTimestamp());
            notifyListeners("audioFocusChanged", payload);
        } catch (Throwable ignored) {
            // Never disrupt playback on diagnostics focus callback
        }
    };

    private final AudioDeviceCallback audioDeviceCallback = new AudioDeviceCallback() {
        @Override
        public void onAudioDevicesAdded(AudioDeviceInfo[] addedDevices) {
            if (containsOutputDevice(addedDevices)) {
                emitRouteChanged();
            }
        }

        @Override
        public void onAudioDevicesRemoved(AudioDeviceInfo[] removedDevices) {
            if (containsOutputDevice(removedDevices)) {
                emitRouteChanged();
            }
        }
    };

    @Override
    public void load() {
        super.load();
        Context ctx = getContext();
        if (ctx != null) {
            Object svc = ctx.getSystemService(Context.AUDIO_SERVICE);
            if (svc instanceof AudioManager) {
                audioManager = (AudioManager) svc;
                registerDeviceCallbackSafe();
            }
        }
    }

    private void registerDeviceCallbackSafe() {
        if (audioManager == null || deviceCallbackRegistered) return;
        try {
            audioManager.registerAudioDeviceCallback(audioDeviceCallback, mainHandler);
            deviceCallbackRegistered = true;
        } catch (Throwable ignored) {
            // Safe guard on restricted OEM builds
        }
    }

    private void unregisterDeviceCallbackSafe() {
        if (audioManager == null || !deviceCallbackRegistered) return;
        try {
            audioManager.unregisterAudioDeviceCallback(audioDeviceCallback);
        } catch (Throwable ignored) {
            // Safe guard if already unregistered during teardown
        } finally {
            deviceCallbackRegistered = false;
        }
    }

    private boolean containsOutputDevice(AudioDeviceInfo[] devices) {
        if (devices == null || devices.length == 0) return false;
        for (AudioDeviceInfo info : devices) {
            if (info != null && info.isSink()) {
                return true;
            }
        }
        return false;
    }

    private void emitRouteChanged() {
        try {
            JSObject snapshot = buildSnapshotObject(lastTrackSampleRate);
            notifyListeners("audioRouteChanged", snapshot);
        } catch (Throwable ignored) {
            // Never disrupt playback or crash UI on diagnostics callback
        }
    }

    @PluginMethod
    public void setFocusMonitoringActive(PluginCall call) {
        boolean active = call != null && Boolean.TRUE.equals(call.getBoolean("active", false));
        ensureAudioManager();
        if (active) {
            requestAudioFocusSafe();
        } else {
            abandonAudioFocusSafe();
        }
        if (call != null) {
            call.resolve();
        }
    }

    private void ensureAudioManager() {
        if (audioManager != null) return;
        Context ctx = getContext();
        if (ctx != null) {
            Object svc = ctx.getSystemService(Context.AUDIO_SERVICE);
            if (svc instanceof AudioManager) {
                audioManager = (AudioManager) svc;
                registerDeviceCallbackSafe();
            }
        }
    }

    @SuppressWarnings("deprecation")
    private void requestAudioFocusSafe() {
        if (audioManager == null || focusHeld) return;
        try {
            int result;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (focusRequest == null) {
                    AudioAttributes attrs = new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_MEDIA)
                            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                            .build();
                    focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                            .setAudioAttributes(attrs)
                            .setAcceptsDelayedFocusGain(true)
                            .setOnAudioFocusChangeListener(focusChangeListener, mainHandler)
                            .build();
                }
                result = audioManager.requestAudioFocus(focusRequest);
            } else {
                result = audioManager.requestAudioFocus(
                        focusChangeListener,
                        AudioManager.STREAM_MUSIC,
                        AudioManager.AUDIOFOCUS_GAIN
                );
            }
            if (result == AudioManager.AUDIOFOCUS_REQUEST_GRANTED) {
                focusHeld = true;
                JSObject payload = new JSObject();
                payload.put("state", "granted");
                payload.put("reason", "AUDIOFOCUS_REQUEST_GRANTED");
                payload.put("timestamp", isoTimestamp());
                notifyListeners("audioFocusChanged", payload);
            }
        } catch (Throwable ignored) {
            // Safe guard on restricted OEM builds
        }
    }

    @SuppressWarnings("deprecation")
    private void abandonAudioFocusSafe() {
        if (audioManager == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && focusRequest != null) {
                audioManager.abandonAudioFocusRequest(focusRequest);
            } else {
                audioManager.abandonAudioFocus(focusChangeListener);
            }
        } catch (Throwable ignored) {
            // Safe guard on teardown
        } finally {
            focusHeld = false;
        }
    }

    @PluginMethod
    public void getSnapshot(PluginCall call) {
        try {
            Integer trackSampleRate = null;
            if (call != null && call.hasOption("trackSampleRate")) {
                Integer parsed = call.getInt("trackSampleRate");
                if (parsed != null && parsed > 0) {
                    trackSampleRate = parsed;
                }
            }
            lastTrackSampleRate = trackSampleRate;
            JSObject snapshot = buildSnapshotObject(trackSampleRate);
            if (call != null) {
                call.resolve(snapshot);
            }
        } catch (Throwable ex) {
            if (call != null) {
                call.reject("Unable to read audio diagnostics: " + ex.getMessage());
            }
        }
    }

    private int getRoutePriority(int type) {
        if (type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP) {
            return 100;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            if (type == AudioDeviceInfo.TYPE_BLE_HEADSET || type == AudioDeviceInfo.TYPE_BLE_SPEAKER) {
                return 95;
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (type == AudioDeviceInfo.TYPE_BLE_BROADCAST) {
                return 92;
            }
        }
        if (type == AudioDeviceInfo.TYPE_WIRED_HEADSET || type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES) {
            return 80;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && type == AudioDeviceInfo.TYPE_USB_HEADSET) {
            return 70;
        }
        if (type == AudioDeviceInfo.TYPE_USB_DEVICE || type == AudioDeviceInfo.TYPE_USB_ACCESSORY) {
            return 65;
        }
        if (type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) {
            return 40;
        }
        if (type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER_SAFE) {
            return 35;
        }
        return 10;
    }

    private String mapRouteType(int type) {
        if (type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP) return "bluetooth_a2dp";
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            if (type == AudioDeviceInfo.TYPE_BLE_HEADSET || type == AudioDeviceInfo.TYPE_BLE_SPEAKER) {
                return "bluetooth_a2dp";
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (type == AudioDeviceInfo.TYPE_BLE_BROADCAST) {
                return "bluetooth_a2dp";
            }
        }
        if (type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO) return "bluetooth_sco";
        if (type == AudioDeviceInfo.TYPE_WIRED_HEADSET || type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES) {
            return "wired_headset";
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && type == AudioDeviceInfo.TYPE_USB_HEADSET) {
            return "usb_audio";
        }
        if (type == AudioDeviceInfo.TYPE_USB_DEVICE || type == AudioDeviceInfo.TYPE_USB_ACCESSORY) {
            return "usb_audio";
        }
        if (type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER || type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER_SAFE) {
            return "speaker";
        }
        return "unknown";
    }

    private String mapRouteLabel(int type) {
        if (type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP) return "Bluetooth A2DP";
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            if (type == AudioDeviceInfo.TYPE_BLE_HEADSET) return "BLE Audio Headset";
            if (type == AudioDeviceInfo.TYPE_BLE_SPEAKER) return "BLE Audio Speaker";
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (type == AudioDeviceInfo.TYPE_BLE_BROADCAST) return "BLE Audio Broadcast";
        }
        if (type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO) return "Bluetooth SCO";
        if (type == AudioDeviceInfo.TYPE_WIRED_HEADSET) return "Wired Headset";
        if (type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES) return "Wired Headphones";
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && type == AudioDeviceInfo.TYPE_USB_HEADSET) {
            return "USB Audio Headset";
        }
        if (type == AudioDeviceInfo.TYPE_USB_DEVICE || type == AudioDeviceInfo.TYPE_USB_ACCESSORY) {
            return "USB Audio";
        }
        if (type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER || type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER_SAFE) {
            return "Built-in Speaker";
        }
        return "Android Audio Output";
    }

    private boolean isBluetoothDeviceType(int type) {
        if (type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP || type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO) {
            return true;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            if (type == AudioDeviceInfo.TYPE_BLE_HEADSET || type == AudioDeviceInfo.TYPE_BLE_SPEAKER) {
                return true;
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (type == AudioDeviceInfo.TYPE_BLE_BROADCAST) {
                return true;
            }
        }
        return false;
    }

    private AudioDeviceInfo selectPrimaryOutputDevice(AudioManager manager) {
        if (manager == null) return null;
        AudioDeviceInfo[] outputs = null;
        try {
            outputs = manager.getDevices(AudioManager.GET_DEVICES_OUTPUTS);
        } catch (Throwable ignored) {
            return null;
        }
        if (outputs == null || outputs.length == 0) return null;

        AudioDeviceInfo best = null;
        int bestPriority = -1;
        for (AudioDeviceInfo device : outputs) {
            if (device == null) continue;
            int priority = getRoutePriority(device.getType());
            if (priority > bestPriority) {
                bestPriority = priority;
                best = device;
            }
        }
        return best;
    }

    private Integer parsePositiveProperty(AudioManager manager, String propertyKey) {
        if (manager == null) return null;
        try {
            String raw = manager.getProperty(propertyKey);
            if (raw == null || raw.trim().isEmpty()) return null;
            int val = Integer.parseInt(raw.trim());
            return val > 0 ? val : null;
        } catch (Throwable ignored) {
            return null;
        }
    }

    private String resolveFriendlyDeviceName(AudioDeviceInfo device, String fallbackLabel) {
        if (device == null) return fallbackLabel;
        try {
            CharSequence prod = device.getProductName();
            if (prod != null) {
                String trimmed = prod.toString().trim();
                if (!trimmed.isEmpty()) {
                    return trimmed;
                }
            }
        } catch (Throwable ignored) {
            // Never prompt or fail if OEM restricts product name
        }
        return fallbackLabel;
    }

    private String isoTimestamp() {
        SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        sdf.setTimeZone(TimeZone.getTimeZone("UTC"));
        return sdf.format(new Date());
    }

    private JSObject buildSnapshotObject(Integer trackSampleRate) {
        if (audioManager == null) {
            Context ctx = getContext();
            if (ctx != null) {
                Object svc = ctx.getSystemService(Context.AUDIO_SERVICE);
                if (svc instanceof AudioManager) {
                    audioManager = (AudioManager) svc;
                    registerDeviceCallbackSafe();
                }
            }
        }

        AudioDeviceInfo primary = selectPrimaryOutputDevice(audioManager);
        int deviceType = primary != null ? primary.getType() : -1;
        String outputRoute = primary != null ? mapRouteLabel(deviceType) : "Unknown Route";
        String routeType = primary != null ? mapRouteType(deviceType) : "unknown";
        boolean isBluetooth = primary != null && isBluetoothDeviceType(deviceType);
        String deviceName = resolveFriendlyDeviceName(primary, outputRoute);

        Integer mixerSampleRate = parsePositiveProperty(audioManager, AudioManager.PROPERTY_OUTPUT_SAMPLE_RATE);
        Integer framesPerBuffer = parsePositiveProperty(audioManager, AudioManager.PROPERTY_OUTPUT_FRAMES_PER_BUFFER);

        JSArray supportedRatesArray = new JSArray();
        boolean supportedListNonEmpty = false;
        boolean supportedContainsTrackRate = false;
        if (primary != null) {
            try {
                int[] rates = primary.getSampleRates();
                if (rates != null && rates.length > 0) {
                    supportedListNonEmpty = true;
                    for (int r : rates) {
                        if (r > 0) {
                            supportedRatesArray.put(r);
                            if (trackSampleRate != null && r == trackSampleRate) {
                                supportedContainsTrackRate = true;
                            }
                        }
                    }
                }
            } catch (Throwable ignored) {
                // Safe guard
            }
        }

        String resamplingStatus = "Unknown";
        boolean resamplingLikely = false;
        if (trackSampleRate != null && trackSampleRate > 0) {
            if (mixerSampleRate != null && mixerSampleRate > 0) {
                if (mixerSampleRate.equals(trackSampleRate) && (!supportedListNonEmpty || supportedContainsTrackRate)) {
                    resamplingStatus = "Passthrough";
                    resamplingLikely = false;
                } else {
                    resamplingStatus = "Resampling Likely";
                    resamplingLikely = true;
                }
            } else if (supportedListNonEmpty) {
                if (supportedContainsTrackRate) {
                    resamplingStatus = "Passthrough";
                    resamplingLikely = false;
                } else {
                    resamplingStatus = "Resampling Likely";
                    resamplingLikely = true;
                }
            }
        }

        JSObject out = new JSObject();
        out.put("timestamp", isoTimestamp());
        out.put("outputRoute", outputRoute);
        out.put("routeType", routeType);
        out.put("deviceName", deviceName);
        out.put("isBluetooth", isBluetooth);
        if (mixerSampleRate != null) {
            out.put("sampleRate", mixerSampleRate);
        }
        if (framesPerBuffer != null) {
            out.put("framesPerBuffer", framesPerBuffer);
        }
        if (trackSampleRate != null && trackSampleRate > 0) {
            out.put("trackSampleRate", trackSampleRate);
        }
        out.put("supportedSampleRates", supportedRatesArray);
        out.put("resamplingLikely", resamplingLikely);
        out.put("resamplingStatus", resamplingStatus);
        if (isBluetooth) {
            out.put("codecNote", BT_CODEC_NOTE);
        }
        return out;
    }

    @Override
    protected void handleOnDestroy() {
        abandonAudioFocusSafe();
        unregisterDeviceCallbackSafe();
        mainHandler.removeCallbacksAndMessages(null);
        super.handleOnDestroy();
    }
}
`;
fs.writeFileSync(
  path.join(javaPackageDir, 'AudioDiagnosticsPlugin.java'),
  audioDiagnosticsPluginJava,
  'utf8'
);
console.log('Generated AudioDiagnosticsPlugin.java.');

// 7. Write MainActivity.java registering KafalPlaybackPlugin and AudioDiagnosticsPlugin AND preserving WakeLock + WebView bridge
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
        registerPlugin(AudioDiagnosticsPlugin.class);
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
console.log('Generated MainActivity.java with KafalPlaybackPlugin & AudioDiagnosticsPlugin registration and background WakeLock bridge.');
