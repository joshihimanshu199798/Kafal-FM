package com.joshihimanshu199798.kafalfm;

import android.content.ComponentName;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import androidx.annotation.NonNull;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.session.MediaController;
import androidx.media3.session.SessionToken;
import androidx.core.content.ContextCompat;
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
        long startPositionMs = call.getLong("startPositionMs", 0L);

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
        long positionMs = call.getLong("positionMs", 0L);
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
