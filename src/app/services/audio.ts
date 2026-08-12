import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';

import { Song } from '../_shared/models/song';
import { formatArtistNames } from './artist-utils';
import { ARTWORK_SIZE, songArtworkUrl } from './artwork-url';
import { LastfmService, scrobbleThresholdSeconds } from './lastfm';
import { PlayHistoryService } from './play-history';

@Injectable({
  providedIn: 'root',
})
export class AudioService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly audio = new Audio();
  private readonly playHistoryService = inject(PlayHistoryService);
  private readonly lastfmService = inject(LastfmService);

  private progressAnimationFrameId: number | null = null;

  /** Whether a listen has already been recorded for the currently playing song. */
  private listenRecordedForCurrentSong = false;

  /** Whether a scrobble has already been queued for the currently playing song. */
  private scrobbleRecordedForCurrentSong = false;

  /** Playback start of the current song (unix seconds); sent with listen/scrobble events. */
  private currentPlayedAt = 0;

  readonly currentSong = signal<Song | null>(null);
  readonly playlist = signal<Song[]>([]);
  readonly isPlaying = signal(false);
  readonly currentTime = signal(0);
  readonly duration = signal(0);
  readonly volume = signal(1);

  private readonly syncCurrentTime = () => {
    this.currentTime.set(this.normalizeTime(this.audio.currentTime));
    this.checkListenThreshold();
    this.checkScrobbleThreshold();
  };

  private readonly syncDuration = () => {
    this.duration.set(this.normalizeTime(this.audio.duration));
  };

  private readonly handleMetadataLoaded = () => {
    this.syncDuration();
    this.syncCurrentTime();
  };

  private readonly handlePlay = () => {
    this.isPlaying.set(true);
    this.startProgressUpdates();
    this.setMediaSessionPlaybackState('playing');
  };

  private readonly handlePause = () => {
    this.syncCurrentTime();
    this.isPlaying.set(false);
    this.stopProgressUpdates();
    this.setMediaSessionPlaybackState('paused');
  };

  private readonly handleEnded = () => {
    this.syncCurrentTime();
    this.stopProgressUpdates();
    // For songs shorter than 30 s, the threshold is completion — record listen here.
    this.recordListenOnSongEnd();
    this.next();
  };

  private readonly handleVisibilityChange = () => {
    this.syncCurrentTime();

    if (this.document.hidden) {
      this.stopProgressUpdates();
      return;
    }

    this.startProgressUpdates();
  };

  constructor() {
    this.audio.preload = 'metadata';

    this.audio.addEventListener('timeupdate', this.syncCurrentTime);
    this.audio.addEventListener('loadedmetadata', this.handleMetadataLoaded);
    this.audio.addEventListener('durationchange', this.syncDuration);
    this.audio.addEventListener('play', this.handlePlay);
    this.audio.addEventListener('playing', this.handlePlay);
    this.audio.addEventListener('pause', this.handlePause);
    this.audio.addEventListener('seeking', this.syncCurrentTime);
    this.audio.addEventListener('seeked', this.syncCurrentTime);
    this.audio.addEventListener('ended', this.handleEnded);
    this.document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.setupMediaSession();

    this.destroyRef.onDestroy(() => {
      this.stopProgressUpdates();
      this.audio.removeEventListener('timeupdate', this.syncCurrentTime);
      this.audio.removeEventListener('loadedmetadata', this.handleMetadataLoaded);
      this.audio.removeEventListener('durationchange', this.syncDuration);
      this.audio.removeEventListener('play', this.handlePlay);
      this.audio.removeEventListener('playing', this.handlePlay);
      this.audio.removeEventListener('pause', this.handlePause);
      this.audio.removeEventListener('seeking', this.syncCurrentTime);
      this.audio.removeEventListener('seeked', this.syncCurrentTime);
      this.audio.removeEventListener('ended', this.handleEnded);
      this.document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    });
  }

  playSong(song: Song, playlist: Song[] = []) {
    this.stopProgressUpdates();
    this.currentSong.set(song);
    this.listenRecordedForCurrentSong = false;
    this.scrobbleRecordedForCurrentSong = false;
    this.currentPlayedAt = Math.floor(Date.now() / 1000);
    this.lastfmService.nowPlaying(song.id);

    if (playlist.length > 0) {
      this.playlist.set(playlist);
    }

    this.currentTime.set(0);
    this.duration.set(this.normalizeTime(song.duration));
    this.audio.src = `http://localhost:8080/api/stream/${song.id}`;
    this.audio.load();
    this.updateMediaSessionMetadata(song);
    void this.play();
  }

  next() {
    const current = this.currentSong();
    const list = this.playlist();
    if (!current || list.length === 0) return;

    const index = list.findIndex((song) => song.id === current.id);
    if (index !== -1 && index < list.length - 1) {
      this.playSong(list[index + 1], list);
    } else {
      // End of playlist
      this.isPlaying.set(false);
    }
  }

  previous() {
    // If playing for more than 3 seconds, restart
    if (this.currentTime() > 3) {
      this.seek(0);
      return;
    }

    const current = this.currentSong();
    const list = this.playlist();
    if (!current || list.length === 0) return;

    const index = list.findIndex((song) => song.id === current.id);
    if (index > 0) {
      this.playSong(list[index - 1], list);
    } else {
      // Start of playlist, just restart
      this.seek(0);
    }
  }

  async play(): Promise<void> {
    this.isPlaying.set(true);

    try {
      await this.audio.play();
      this.startProgressUpdates();
    } catch {
      this.isPlaying.set(false);
      this.stopProgressUpdates();
    }
  }

  pause() {
    this.audio.pause();
    this.isPlaying.set(false);
    this.stopProgressUpdates();
    this.syncCurrentTime();
  }

  togglePlay() {
    if (this.isPlaying()) {
      this.pause();
      return;
    }

    void this.play();
  }

  seek(time: number) {
    const nextTime = this.clampTime(time, this.duration());
    this.audio.currentTime = nextTime;
    this.currentTime.set(nextTime);

    if (this.isPlaying()) {
      this.startProgressUpdates();
    }
  }

  setVolume(vol: number) {
    const nextVolume = this.clampVolume(vol);
    this.audio.volume = nextVolume;
    this.volume.set(nextVolume);
  }

  // ─── Media Session ─────────────────────────────────────────────

  /**
   * Wires OS-level media controls (lock screen, notification shade, media
   * keys) to playback. No-op in browsers without the Media Session API.
   */
  private setupMediaSession(): void {
    if (!('mediaSession' in navigator)) {
      return;
    }
    this.setMediaSessionHandler('play', () => {
      void this.play();
    });
    this.setMediaSessionHandler('pause', () => this.pause());
    this.setMediaSessionHandler('previoustrack', () => this.previous());
    this.setMediaSessionHandler('nexttrack', () => this.next());
    this.setMediaSessionHandler('seekto', (details) => {
      if (details.seekTime !== undefined) {
        this.seek(details.seekTime);
      }
    });
  }

  private setMediaSessionHandler(
    action: MediaSessionAction,
    handler: MediaSessionActionHandler,
  ): void {
    try {
      navigator.mediaSession.setActionHandler(action, handler);
    } catch {
      // Some browsers don't support every action — skip unsupported ones.
    }
  }

  private updateMediaSessionMetadata(song: Song): void {
    if (!('mediaSession' in navigator)) {
      return;
    }
    navigator.mediaSession.metadata = new MediaMetadata({
      title: song.title,
      artist: formatArtistNames(song.primary_artists),
      album: song.album,
      artwork: [
        {
          src: songArtworkUrl(song.id, ARTWORK_SIZE.MEDIUM),
          sizes: `${ARTWORK_SIZE.MEDIUM}x${ARTWORK_SIZE.MEDIUM}`,
          type: 'image/jpeg',
        },
        {
          src: songArtworkUrl(song.id, ARTWORK_SIZE.CARD),
          sizes: `${ARTWORK_SIZE.CARD}x${ARTWORK_SIZE.CARD}`,
          type: 'image/jpeg',
        },
      ],
    });
  }

  private setMediaSessionPlaybackState(state: MediaSessionPlaybackState): void {
    if (!('mediaSession' in navigator)) {
      return;
    }
    navigator.mediaSession.playbackState = state;
  }

  /**
   * Records a listen for the current song if it is shorter than 30 seconds
   * (threshold = full completion) and has not been recorded yet.
   * Called from handleEnded, before next() so currentSong is still the finished song.
   */
  private recordListenOnSongEnd(): void {
    if (this.listenRecordedForCurrentSong) return;
    const song = this.currentSong();
    if (!song) return;

    if (song.duration < 30) {
      this.listenRecordedForCurrentSong = true;
      void this.playHistoryService.recordPlay(song.id, this.currentPlayedAt);
    }
  }

  /**
   * Queues a Last.fm scrobble when playback reaches the Last.fm threshold:
   * tracks longer than 30 s, played for half their duration or 4 minutes,
   * whichever comes first. Independent of the 30 s play-history threshold.
   */
  private checkScrobbleThreshold(): void {
    if (this.scrobbleRecordedForCurrentSong) return;
    const song = this.currentSong();
    if (!song) return;

    const threshold = scrobbleThresholdSeconds(song.duration);
    if (threshold === null) return;

    if (this.audio.currentTime >= threshold) {
      this.scrobbleRecordedForCurrentSong = true;
      this.lastfmService.scrobble(song.id, this.currentPlayedAt);
    }
  }

  /**
   * Records a listen for the current song when playback reaches the 30-second
   * threshold (only for songs ≥ 30 seconds long).
   * Called on every timeupdate / animation-frame via syncCurrentTime — fast-path
   * via the listenRecordedForCurrentSong guard.
   */
  private checkListenThreshold(): void {
    if (this.listenRecordedForCurrentSong) return;
    const song = this.currentSong();
    if (!song) return;

    if (song.duration >= 30 && this.audio.currentTime >= 30) {
      this.listenRecordedForCurrentSong = true;
      void this.playHistoryService.recordPlay(song.id, this.currentPlayedAt);
    }
  }

  private startProgressUpdates() {
    if (
      this.progressAnimationFrameId !== null ||
      this.audio.paused ||
      this.audio.ended ||
      this.document.hidden
    ) {
      return;
    }

    const updateProgress = () => {
      this.progressAnimationFrameId = null;
      this.syncCurrentTime();

      if (!this.audio.paused && !this.audio.ended && !this.document.hidden) {
        this.progressAnimationFrameId = this.requestAnimationFrame(updateProgress);
      }
    };

    this.progressAnimationFrameId = this.requestAnimationFrame(updateProgress);
  }

  private stopProgressUpdates() {
    if (this.progressAnimationFrameId === null) {
      return;
    }

    this.cancelAnimationFrame(this.progressAnimationFrameId);
    this.progressAnimationFrameId = null;
  }

  private requestAnimationFrame(callback: FrameRequestCallback): number {
    if (typeof globalThis.requestAnimationFrame === 'function') {
      return globalThis.requestAnimationFrame(callback);
    }

    return globalThis.setTimeout(() => callback(this.now()), 16);
  }

  private cancelAnimationFrame(id: number) {
    if (typeof globalThis.cancelAnimationFrame === 'function') {
      globalThis.cancelAnimationFrame(id);
      return;
    }

    clearTimeout(id);
  }

  private now(): number {
    if (typeof globalThis.performance?.now === 'function') {
      return globalThis.performance.now();
    }

    return Date.now();
  }

  private clampTime(time: number, maxDuration: number): number {
    const normalizedTime = this.normalizeTime(time);

    if (maxDuration <= 0) {
      return normalizedTime;
    }

    return Math.min(normalizedTime, maxDuration);
  }

  private clampVolume(volume: number): number {
    return Math.min(Math.max(volume, 0), 1);
  }

  private normalizeTime(value: number): number {
    if (!Number.isFinite(value) || value < 0) {
      return 0;
    }

    return value;
  }
}
