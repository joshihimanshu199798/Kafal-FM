package com.joshihimanshu199798.kafalfm;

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
 *
 * Keeps a single ExoPlayer instance alive across tab switches, Activity pauses,
 * and lock-screen states with network wake lock, audio-focus handling, and
 * noisy-output (unplugged headset) auto-pause.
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
                .setAudioAttributes(audioAttributes, /* handleAudioFocus= */ true)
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
