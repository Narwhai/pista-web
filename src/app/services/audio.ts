import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';

import { Queue, QueueEntry } from '../_shared/models/queue';
import { Song } from '../_shared/models/song';
import { formatArtistNames } from './artist-utils';
import { ARTWORK_SIZE, songArtworkUrl } from './artwork-url';
import { LastfmService, scrobbleThresholdSeconds } from './lastfm';
import { PlayHistoryService } from './play-history';
import { QueuesService } from './queues';
import { FeatureFlagsService } from './feature-flags';
import { knownDuration } from './time-utils';

const PREVIOUS_RESTART_THRESHOLD_SECONDS = 3;
const RESUME_PERSIST_INTERVAL_MS = 10_000;

export interface PlaybackSource {
  sourceKind: string;
  sourceId?: number;
  sourceDisplay?: string;
}

interface LocalPlaybackEntry {
  id: number;
  song: Song;
}

@Injectable({
  providedIn: 'root',
})
export class AudioService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly audio = new Audio();
  private readonly playHistoryService = inject(PlayHistoryService);
  private readonly lastfmService = inject(LastfmService);
  private readonly queues = inject(QueuesService);
  private readonly flags = inject(FeatureFlagsService);

  private progressAnimationFrameId: number | null = null;
  private resumePersistTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingResumeSeconds: number | null = null;
  private metadataLoaded = false;
  private navigationInFlight = false;
  private localEntries: LocalPlaybackEntry[] = [];
  private localCurrentIndex = -1;
  private loadedQueueId: number | null = null;

  /** Whether a listen has already been recorded for the current occurrence. */
  private listenRecordedForCurrentSong = false;
  /** Whether a scrobble has already been queued for the current occurrence. */
  private scrobbleRecordedForCurrentSong = false;
  /** Whether Last.fm received now-playing for this occurrence. */
  private nowPlayingAnnouncedForCurrentSong = false;
  /** Playback start of the current occurrence (unix seconds). */
  private currentPlayedAt = 0;

  readonly currentSong = signal<Song | null>(null);
  readonly currentEntryId = signal<number | null>(null);
  readonly isPlaying = signal(false);
  readonly currentTime = signal(0);
  readonly duration = signal<number | null>(null);
  readonly volume = signal(1);
  readonly queueError = signal<string | null>(null);
  readonly activeQueue = this.queues.activeQueue;
  readonly remainingEntries = computed(() => this.queues.activeQueue()?.entries ?? []);
  readonly historyCount = computed(() => this.queues.activeQueue()?.history_count ?? 0);
  readonly activeQueueName = computed(() => {
    const queue = this.queues.activeQueue();
    if (queue === null) {
      return null;
    }
    if (queue.name !== null) {
      return queue.name;
    }
    if (queue.source_display !== null) {
      return queue.source_display;
    }
    if (queue.source_kind !== null) {
      return `${queue.source_kind} session`;
    }
    return 'Temporary session';
  });

  private readonly syncCurrentTime = () => {
    // Loading/seeking must not replace a saved resume position with the element's
    // initial zero, or record listens before that position has been applied.
    if (this.pendingResumeSeconds !== null) {
      return;
    }
    this.currentTime.set(this.normalizeTime(this.audio.currentTime));
    this.checkListenThreshold();
    this.checkScrobbleThreshold();
    this.scheduleResumePersistence();
  };

  private readonly syncDuration = () => {
    this.duration.set(
      knownDuration(this.audio.duration) ?? knownDuration(this.currentSong()?.duration),
    );
    this.applyPendingResume();
  };

  private readonly handleMetadataLoaded = () => {
    this.metadataLoaded = true;
    this.syncDuration();
    this.syncCurrentTime();
  };

  private applyPendingResume(): void {
    if (!this.metadataLoaded || this.pendingResumeSeconds === null) {
      return;
    }
    const resumeTime = this.clampTime(this.pendingResumeSeconds, this.duration());
    try {
      this.audio.currentTime = resumeTime;
    } catch {
      // Some media cannot seek yet. Retain the saved position and retry when
      // duration metadata changes rather than persisting a destructive zero.
      return;
    }
    this.currentTime.set(resumeTime);
    this.pendingResumeSeconds = null;
  }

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
    void this.flushResumeState();
  };

  private readonly handleEnded = () => {
    this.syncCurrentTime();
    this.stopProgressUpdates();
    this.recordListenOnSongEnd();
    void this.next();
  };

  private readonly handleVisibilityChange = () => {
    this.syncCurrentTime();
    if (this.document.hidden) {
      this.stopProgressUpdates();
      void this.flushResumeState();
      return;
    }
    this.startProgressUpdates();
  };

  private readonly handlePageLifecycle = () => {
    void this.flushResumeState();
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
    globalThis.addEventListener('pagehide', this.handlePageLifecycle);
    globalThis.addEventListener('beforeunload', this.handlePageLifecycle);
    this.setupMediaSession();

    this.destroyRef.onDestroy(() => {
      void this.flushResumeState();
      this.stopProgressUpdates();
      this.clearResumePersistenceTimer();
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
      globalThis.removeEventListener('pagehide', this.handlePageLifecycle);
      globalThis.removeEventListener('beforeunload', this.handlePageLifecycle);
    });
  }

  /**
   * Legacy standalone playback entry point. New source views should call
   * startSource so their order becomes a persisted draft queue.
   */
  playSong(song: Song, songs: Song[] = []): void {
    const sourceSongs = songs.length > 0 ? songs : [song];
    const selectedIndex = sourceSongs.indexOf(song);
    if (selectedIndex === -1) {
      throw new Error('The selected song is not part of the supplied playback source.');
    }
    this.localEntries = sourceSongs.map((entrySong, index) => ({
      id: -(index + 1),
      song: entrySong,
    }));
    this.localCurrentIndex = selectedIndex;
    this.currentEntryId.set(null);
    this.loadedQueueId = null;
    this.loadSong(song, 0, true);
  }

  /** Creates an active persisted draft from a selected ordered source occurrence. */
  async startSource(songs: Song[], selectedSong: Song, source: PlaybackSource): Promise<void> {
    if (songs.length === 0) {
      throw new Error('A playback source must contain at least one song.');
    }
    if (!source.sourceKind.trim()) {
      throw new Error('A playback source kind is required.');
    }
    const startIndex = songs.indexOf(selectedSong);
    if (startIndex === -1) {
      throw new Error('The selected song is not part of the supplied playback source.');
    }

    await this.prepareSourceQueue();
    const queue = await this.queues.createDraftQueue({
      source_kind: source.sourceKind,
      source_id: source.sourceId,
      source_display: source.sourceDisplay,
      song_ids: songs.map((song) => song.id),
      start_index: startIndex,
    });
    this.localEntries = [];
    this.localCurrentIndex = -1;
    this.loadPersistedQueue(queue, true);
  }

  /**
   * Prepares the active queue for a new source session. In single-session
   * mode the previous active draft is replaced; in multi-queue mode it stays
   * resumable, so only its resume position is persisted.
   */
  private async prepareSourceQueue(): Promise<void> {
    if (this.flags.multiQueues()) {
      await this.flushResumeState();
      return;
    }
    const previous = this.queues.activeQueue();
    if (previous !== null && previous.kind === 'draft') {
      // The replaced draft is discarded, so persisting its resume position
      // first would be a wasted request.
      try {
        await this.queues.discardQueue(previous.id, previous.content_revision);
      } catch (error: unknown) {
        // Replacement is best-effort: a stale or expired draft must not block
        // the new session. The replaced draft is invisible in single-session
        // mode and the backend expires it on its own, so the failure is only
        // logged rather than surfaced in the UI.
        console.warn('Failed to discard the replaced listening session', error);
      }
      return;
    }
    await this.flushResumeState();
  }

  /** Restores the server-selected queue paused; restoring never autoplays. */
  async restoreActiveQueue(): Promise<void> {
    const queue = await this.queues.loadActiveQueue(true);
    if (queue === null) {
      return;
    }
    this.loadPersistedQueue(queue, false);
  }

  /** Switches queues after flushing the old queue state and leaves the new one paused. */
  async switchQueue(queueId: number, revision: number): Promise<void> {
    await this.flushResumeState();
    const queue = await this.queues.activateQueue(queueId, revision);
    this.localEntries = [];
    this.localCurrentIndex = -1;
    this.loadPersistedQueue(queue, false);
  }

  /** Applies a queue mutation that may have changed the current head. */
  applyActiveQueueMutation(queue: Queue, continuePlayback: boolean): void {
    const currentEntryId = this.currentEntryId();
    const newHeadEntryId = queue.entries[0]?.entry_id ?? null;
    if (queue.id !== this.queues.activeQueue()?.id) {
      return;
    }
    if (newHeadEntryId !== currentEntryId) {
      this.loadPersistedQueue(queue, continuePlayback);
    }
  }

  async saveActiveDraft(name: string): Promise<Queue> {
    const queue = this.queues.activeQueue();
    if (queue === null || queue.kind !== 'draft') {
      throw new Error('There is no active temporary session to save.');
    }
    return this.queues.saveDraftQueue(queue.id, name, queue.content_revision);
  }

  clearDiscardedQueue(queueId: number): void {
    if (this.loadedQueueId !== queueId) {
      return;
    }
    this.loadedQueueId = null;
    this.localEntries = [];
    this.localCurrentIndex = -1;
    this.clearCurrentPlayback();
  }

  async next(): Promise<void> {
    if (this.navigationInFlight) {
      return;
    }
    this.navigationInFlight = true;
    try {
      const queue = this.queues.activeQueue();
      const currentEntryId = this.currentEntryId();
      if (queue !== null && currentEntryId !== null) {
        const currentHead = queue.entries[0];
        if (currentHead === undefined || currentHead.entry_id !== currentEntryId) {
          await this.restoreActiveQueue();
          return;
        }
        await this.flushResumeState();
        const updatedQueue = await this.queues.advanceQueue(
          queue.id,
          currentEntryId,
          queue.content_revision,
        );
        this.loadPersistedQueue(updatedQueue, updatedQueue.entries.length > 0);
        return;
      }
      this.nextLocalEntry();
    } catch (error: unknown) {
      this.queueError.set(this.messageForError(error));
      await this.tryRestoreAfterQueueFailure();
    } finally {
      this.navigationInFlight = false;
    }
  }

  async previous(): Promise<void> {
    if (this.currentTime() > PREVIOUS_RESTART_THRESHOLD_SECONDS) {
      this.seek(0);
      return;
    }
    if (this.navigationInFlight) {
      return;
    }
    this.navigationInFlight = true;
    try {
      const queue = this.queues.activeQueue();
      const currentEntryId = this.currentEntryId();
      if (queue !== null && currentEntryId !== null) {
        const wasPlaying = this.isPlaying();
        const result = await this.queues.previousQueue(
          queue.id,
          queue.content_revision,
          currentEntryId,
        );
        if (result.restored) {
          this.loadPersistedQueue(result.queue, wasPlaying);
        } else {
          this.seek(0);
        }
        return;
      }
      this.previousLocalEntry();
    } catch (error: unknown) {
      this.queueError.set(this.messageForError(error));
      await this.tryRestoreAfterQueueFailure();
    } finally {
      this.navigationInFlight = false;
    }
  }

  async play(): Promise<void> {
    const song = this.currentSong();
    if (song !== null && this.currentPlayedAt === 0) {
      this.currentPlayedAt = Math.floor(Date.now() / 1000);
    }
    if (
      song !== null &&
      knownDuration(song.duration) !== null &&
      !this.nowPlayingAnnouncedForCurrentSong
    ) {
      this.nowPlayingAnnouncedForCurrentSong = true;
      this.lastfmService.nowPlaying(song.id);
    }
    this.isPlaying.set(true);

    try {
      await this.audio.play();
      this.startProgressUpdates();
    } catch {
      this.isPlaying.set(false);
      this.stopProgressUpdates();
    }
  }

  pause(): void {
    this.audio.pause();
    this.isPlaying.set(false);
    this.stopProgressUpdates();
    this.syncCurrentTime();
    void this.flushResumeState();
  }

  togglePlay(): void {
    if (this.isPlaying()) {
      this.pause();
      return;
    }
    void this.play();
  }

  seek(time: number): void {
    if (!Number.isFinite(time)) {
      return;
    }
    const nextTime = this.clampTime(time, this.duration());
    if (this.currentSong() !== null && !this.metadataLoaded) {
      this.pendingResumeSeconds = nextTime;
    } else {
      try {
        this.audio.currentTime = nextTime;
      } catch {
        // A rejected seek must leave the current playback/resume position intact.
        return;
      }
      this.pendingResumeSeconds = null;
    }
    this.currentTime.set(nextTime);
    void this.flushResumeState();

    if (this.isPlaying()) {
      this.startProgressUpdates();
    }
  }

  setVolume(volume: number): void {
    const nextVolume = this.clampVolume(volume);
    this.audio.volume = nextVolume;
    this.volume.set(nextVolume);
  }

  private loadPersistedQueue(queue: Queue, autoplay: boolean): void {
    // A successfully loaded queue supersedes stale playback errors, which
    // must not outlive the navigation attempt that caused them.
    this.queueError.set(null);
    this.loadedQueueId = queue.id;
    const head = queue.entries[0];
    if (head === undefined) {
      this.clearCurrentPlayback();
      return;
    }
    this.currentEntryId.set(head.entry_id);
    this.loadQueueEntry(head, queue.resume_position_ms, autoplay);
  }

  private loadQueueEntry(entry: QueueEntry, resumePositionMS: number, autoplay: boolean): void {
    this.loadSong(entry.song, resumePositionMS / 1000, autoplay);
  }

  private loadSong(song: Song, resumeSeconds: number, autoplay: boolean): void {
    this.stopProgressUpdates();
    this.clearResumePersistenceTimer();
    this.currentSong.set(song);
    this.listenRecordedForCurrentSong = false;
    this.scrobbleRecordedForCurrentSong = false;
    this.nowPlayingAnnouncedForCurrentSong = false;
    this.currentPlayedAt = 0;
    this.metadataLoaded = false;
    const resumeTime = this.normalizeTime(resumeSeconds);
    this.pendingResumeSeconds = resumeTime > 0 ? resumeTime : null;
    this.currentTime.set(resumeTime);
    this.duration.set(knownDuration(song.duration));
    this.audio.src = `http://localhost:8080/api/stream/${song.id}`;
    this.audio.load();
    this.updateMediaSessionMetadata(song);
    if (autoplay) {
      void this.play();
    } else {
      this.isPlaying.set(false);
      this.setMediaSessionPlaybackState('paused');
    }
  }

  private clearCurrentPlayback(): void {
    this.stopProgressUpdates();
    this.clearResumePersistenceTimer();
    this.currentEntryId.set(null);
    this.currentSong.set(null);
    this.audio.pause();
    this.pendingResumeSeconds = null;
    this.metadataLoaded = false;
    this.currentTime.set(0);
    this.duration.set(null);
    this.isPlaying.set(false);
    this.setMediaSessionPlaybackState('none');
  }

  private nextLocalEntry(): void {
    if (this.localCurrentIndex < 0 || this.localCurrentIndex >= this.localEntries.length - 1) {
      this.isPlaying.set(false);
      this.stopProgressUpdates();
      return;
    }
    this.localCurrentIndex += 1;
    const entry = this.localEntries[this.localCurrentIndex];
    if (entry === undefined) {
      throw new Error('The local playback entry is unavailable.');
    }
    this.loadSong(entry.song, 0, true);
  }

  private previousLocalEntry(): void {
    if (this.localCurrentIndex <= 0) {
      this.seek(0);
      return;
    }
    this.localCurrentIndex -= 1;
    const entry = this.localEntries[this.localCurrentIndex];
    if (entry === undefined) {
      throw new Error('The local playback entry is unavailable.');
    }
    this.loadSong(entry.song, 0, this.isPlaying());
  }

  private scheduleResumePersistence(): void {
    if (this.resumePersistTimer !== null) {
      return;
    }
    if (!this.hasPersistedQueueHead()) {
      return;
    }
    this.resumePersistTimer = setTimeout(() => {
      this.resumePersistTimer = null;
      void this.flushResumeState();
    }, RESUME_PERSIST_INTERVAL_MS);
  }

  private async flushResumeState(): Promise<void> {
    this.clearResumePersistenceTimer();
    const queue = this.queues.activeQueue();
    const entryId = this.currentEntryId();
    const head = queue?.entries[0];
    if (queue === null || entryId === null || head === undefined || head.entry_id !== entryId) {
      return;
    }
    const resumePositionMS = Math.round(
      (this.pendingResumeSeconds ?? this.normalizeTime(this.audio.currentTime)) * 1000,
    );
    try {
      await this.queues.persistPlaybackState(
        queue.id,
        entryId,
        queue.content_revision,
        resumePositionMS,
      );
    } catch (error: unknown) {
      this.queueError.set(this.messageForError(error));
    }
  }

  private clearResumePersistenceTimer(): void {
    if (this.resumePersistTimer === null) {
      return;
    }
    clearTimeout(this.resumePersistTimer);
    this.resumePersistTimer = null;
  }

  private hasPersistedQueueHead(): boolean {
    const queue = this.queues.activeQueue();
    const entryId = this.currentEntryId();
    return queue !== null && entryId !== null && queue.entries[0]?.entry_id === entryId;
  }

  private async tryRestoreAfterQueueFailure(): Promise<void> {
    try {
      const queue = await this.queues.loadActiveQueue(true);
      if (queue !== null) {
        this.loadPersistedQueue(queue, false);
      }
    } catch {
      // The visible queue error already describes the failed command.
    }
  }

  // ─── Media Session ─────────────────────────────────────────────

  private setupMediaSession(): void {
    if (!('mediaSession' in navigator)) {
      return;
    }
    this.setMediaSessionHandler('play', () => {
      void this.play();
    });
    this.setMediaSessionHandler('pause', () => this.pause());
    this.setMediaSessionHandler('previoustrack', () => {
      void this.previous();
    });
    this.setMediaSessionHandler('nexttrack', () => {
      void this.next();
    });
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
      // Some browsers do not support every Media Session action.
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

  private recordListenOnSongEnd(): void {
    if (this.listenRecordedForCurrentSong) {
      return;
    }
    const song = this.currentSong();
    if (song === null || this.currentTime() <= 0) {
      return;
    }
    const duration = knownDuration(song.duration);
    if (duration !== null && duration >= 30) {
      return;
    }
    this.listenRecordedForCurrentSong = true;
    void this.playHistoryService.recordPlay(song.id, this.currentPlayedAt);
  }

  private checkScrobbleThreshold(): void {
    if (this.scrobbleRecordedForCurrentSong) {
      return;
    }
    const song = this.currentSong();
    if (song === null) {
      return;
    }
    const threshold = scrobbleThresholdSeconds(song.duration);
    if (threshold === null || this.audio.currentTime < threshold) {
      return;
    }
    this.scrobbleRecordedForCurrentSong = true;
    this.lastfmService.scrobble(song.id, this.currentPlayedAt);
  }

  private checkListenThreshold(): void {
    if (this.listenRecordedForCurrentSong) {
      return;
    }
    const song = this.currentSong();
    if (song === null || this.audio.currentTime < 30) {
      return;
    }
    const duration = knownDuration(song.duration);
    if (duration !== null && duration < 30) {
      return;
    }
    this.listenRecordedForCurrentSong = true;
    void this.playHistoryService.recordPlay(song.id, this.currentPlayedAt);
  }

  private startProgressUpdates(): void {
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

  private stopProgressUpdates(): void {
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

  private cancelAnimationFrame(id: number): void {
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

  private clampTime(time: number, maxDuration: number | null): number {
    const normalizedTime = this.normalizeTime(time);
    if (maxDuration === null) {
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

  private messageForError(error: unknown): string {
    if (error instanceof Error) {
      return error.message;
    }
    return 'Queue playback could not be updated.';
  }
}
