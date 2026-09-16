import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';

import { Queue } from '../_shared/models/queue';
import { Song } from '../_shared/models/song';
import { LastfmService } from './lastfm';
import { PlayHistoryService } from './play-history';
import { QueuesService } from './queues';
import { FeatureFlagsService } from './feature-flags';
import { AudioService } from './audio';
import { sumSongDurations } from './time-utils';

class QueueAudioElement extends EventTarget {
  src = '';
  preload = '';
  currentTime = 0;
  duration = 0;
  volume = 1;
  paused = true;
  ended = false;

  readonly load = vi.fn(() => {
    this.currentTime = 0;
    this.ended = false;
  });
  readonly play = vi.fn(async () => {
    this.paused = false;
    this.ended = false;
    this.dispatchEvent(new Event('play'));
  });
  readonly pause = vi.fn(() => {
    this.paused = true;
    this.dispatchEvent(new Event('pause'));
  });
}

const duplicateSong: Song = {
  id: 1,
  path: '/music/duplicate.mp3',
  title: 'Duplicate',
  album_id: 1,
  album: 'Session album',
  primary_artists: [{ id: 1, name: 'Artist' }],
  featured_artists: [],
  year: 2026,
  genre: 'Test',
  track_number: 1,
  duration: 180,
  created_at: '2026-01-01T00:00:00Z',
};

function queueWithEntries(entryIds: number[], revision: number): Queue {
  return {
    id: 10,
    kind: 'draft',
    name: null,
    is_main: false,
    source_kind: 'album',
    source_id: 4,
    source_display: 'Session album',
    item_count: entryIds.length,
    duration: sumSongDurations(entryIds.map(() => duplicateSong)),
    history_count: 0,
    content_revision: revision,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    last_activity_at: '2026-01-01T00:00:00Z',
    saved_at: null,
    is_active: true,
    resume_position_ms: 0,
    entries: entryIds.map((entryId, position) => ({
      entry_id: entryId,
      position,
      song: duplicateSong,
    })),
  };
}

describe('AudioService persisted queues', () => {
  let service: AudioService;
  let audio: QueueAudioElement;
  let initialQueue: Queue;
  let advancedQueue: Queue;
  const activeQueue = signal<Queue | null>(null);
  const queueService = {
    activeQueue,
    loadActiveQueue: vi.fn(async () => activeQueue()),
    advanceQueue: vi.fn(async () => advancedQueue),
    previousQueue: vi.fn(async () => ({ queue: initialQueue, restored: true })),
    persistPlaybackState: vi.fn(async () => advancedQueue),
    createDraftQueue: vi.fn(async (request: unknown) => {
      void request;
      return advancedQueue;
    }),
    activateQueue: vi.fn(async () => advancedQueue),
    saveDraftQueue: vi.fn(async () => advancedQueue),
    discardQueue: vi.fn(async () => undefined),
  };
  const lastfmService = {
    nowPlaying: vi.fn(),
    scrobble: vi.fn(),
  };
  const playHistoryService = {
    recordPlay: vi.fn(async () => undefined),
  };

  beforeEach(() => {
    audio = new QueueAudioElement();
    initialQueue = queueWithEntries([101, 102], 1);
    advancedQueue = queueWithEntries([102], 2);
    activeQueue.set(initialQueue);
    queueService.loadActiveQueue.mockClear();
    queueService.advanceQueue.mockClear();
    queueService.previousQueue.mockClear();
    queueService.persistPlaybackState.mockClear();
    queueService.createDraftQueue.mockClear();
    queueService.activateQueue.mockClear();
    queueService.saveDraftQueue.mockClear();
    queueService.discardQueue.mockClear();
    queueService.advanceQueue.mockImplementation(async () => {
      activeQueue.set(advancedQueue);
      return advancedQueue;
    });
    queueService.previousQueue.mockImplementation(async () => {
      activeQueue.set(initialQueue);
      return { queue: initialQueue, restored: true };
    });

    vi.stubGlobal(
      'Audio',
      vi.fn(function (this: QueueAudioElement) {
        Object.setPrototypeOf(audio, QueueAudioElement.prototype);
        return audio;
      }),
    );
    TestBed.configureTestingModule({
      providers: [
        { provide: QueuesService, useValue: queueService },
        { provide: LastfmService, useValue: lastfmService },
        { provide: PlayHistoryService, useValue: playHistoryService },
      ],
    });
    TestBed.inject(FeatureFlagsService).multiQueues.set(true);
    service = TestBed.inject(AudioService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
  });

  it('restores a queue paused and navigates duplicate occurrences by entry identity', async () => {
    await service.restoreActiveQueue();

    expect(service.currentEntryId()).toBe(101);
    expect(service.currentSong()?.id).toBe(duplicateSong.id);
    expect(audio.play).not.toHaveBeenCalled();

    await service.next();

    expect(queueService.advanceQueue).toHaveBeenCalledWith(10, 101, 1);
    expect(service.currentEntryId()).toBe(102);
    expect(service.currentSong()?.id).toBe(duplicateSong.id);
  });

  it('preserves an unknown track resume position until native metadata allows applying it', async () => {
    const unknownSong: Song = { ...duplicateSong, duration: null };
    activeQueue.set({
      ...initialQueue,
      duration: null,
      resume_position_ms: 75000,
      entries: [{ entry_id: 101, position: 0, song: unknownSong }],
    });
    await service.restoreActiveQueue();
    expect(service.duration()).toBeNull();
    expect(service.currentTime()).toBe(75);
    audio.dispatchEvent(new Event('timeupdate'));
    audio.pause();
    expect(queueService.persistPlaybackState).toHaveBeenLastCalledWith(10, 101, 1, 75000);
    expect(service.currentTime()).toBe(75);

    audio.duration = NaN;
    audio.dispatchEvent(new Event('loadedmetadata'));
    expect(audio.currentTime).toBe(75);
    audio.currentTime = 80;
    audio.dispatchEvent(new Event('timeupdate'));
    audio.pause();
    expect(queueService.persistPlaybackState).toHaveBeenLastCalledWith(10, 101, 1, 80000);
  });

  it('uses the persisted previous command instead of matching duplicate song ids', async () => {
    await service.restoreActiveQueue();
    await service.next();

    await service.previous();

    expect(queueService.previousQueue).toHaveBeenCalledWith(10, 2, 102);
    expect(service.currentEntryId()).toBe(101);
  });

  it('creates source drafts from the selected source occurrence onward', async () => {
    const secondSong: Song = { ...duplicateSong, id: 2, title: 'Second' };
    const sourceQueue = queueWithEntries([201], 0);
    queueService.createDraftQueue.mockImplementationOnce(async (request: unknown) => {
      expect(request).toEqual({
        source_kind: 'album',
        source_id: 4,
        source_display: 'Session album',
        song_ids: [duplicateSong.id, secondSong.id],
        start_index: 1,
      });
      activeQueue.set(sourceQueue);
      return sourceQueue;
    });

    await service.startSource([duplicateSong, secondSong], secondSong, {
      sourceKind: 'album',
      sourceId: 4,
      sourceDisplay: 'Session album',
    });

    expect(service.currentEntryId()).toBe(201);
    expect(audio.play).toHaveBeenCalled();
    expect(queueService.discardQueue).not.toHaveBeenCalled();
  });

  describe('single-session mode (multi-queue flag disabled)', () => {
    beforeEach(() => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          { provide: QueuesService, useValue: queueService },
          { provide: LastfmService, useValue: lastfmService },
          { provide: PlayHistoryService, useValue: playHistoryService },
        ],
      });
      // The fresh FeatureFlagsService keeps multiQueues disabled by default.
      queueService.discardQueue.mockClear();
      queueService.createDraftQueue.mockClear();
      queueService.persistPlaybackState.mockClear();
      activeQueue.set(initialQueue);
      service = TestBed.inject(AudioService);
    });

    it('replaces the previous active draft when a new source starts', async () => {
      queueService.createDraftQueue.mockImplementation(async () => {
        activeQueue.set(advancedQueue);
        return advancedQueue;
      });

      await service.startSource([duplicateSong], duplicateSong, {
        sourceKind: 'album',
        sourceId: 4,
        sourceDisplay: 'Session album',
      });

      expect(queueService.discardQueue).toHaveBeenCalledWith(10, 1);
      expect(queueService.persistPlaybackState).not.toHaveBeenCalled();
      expect(queueService.createDraftQueue).toHaveBeenCalledTimes(1);
      expect(service.currentEntryId()).toBe(102);
      expect(audio.play).toHaveBeenCalled();
    });

    it('still starts the new source when discarding the previous draft fails', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      queueService.discardQueue.mockRejectedValueOnce(new Error('stale revision'));
      queueService.createDraftQueue.mockImplementation(async () => {
        activeQueue.set(advancedQueue);
        return advancedQueue;
      });

      await service.startSource([duplicateSong], duplicateSong, {
        sourceKind: 'album',
        sourceId: 4,
        sourceDisplay: 'Session album',
      });

      expect(queueService.createDraftQueue).toHaveBeenCalledTimes(1);
      expect(service.currentEntryId()).toBe(102);
      expect(service.queueError()).toBeNull();
      expect(warnSpy).toHaveBeenCalledTimes(1);
      warnSpy.mockRestore();
    });

    it('never discards an active saved queue, only persists its resume position', async () => {
      const savedQueue: Queue = { ...initialQueue, kind: 'saved', name: 'Gym', is_main: true };
      activeQueue.set(savedQueue);
      await service.restoreActiveQueue();
      queueService.createDraftQueue.mockImplementation(async () => {
        activeQueue.set(advancedQueue);
        return advancedQueue;
      });

      await service.startSource([duplicateSong], duplicateSong, {
        sourceKind: 'album',
        sourceId: 4,
        sourceDisplay: 'Session album',
      });

      expect(queueService.discardQueue).not.toHaveBeenCalled();
      expect(queueService.persistPlaybackState).toHaveBeenCalledWith(10, 101, 1, 0);
      expect(service.currentEntryId()).toBe(102);
    });
  });
});
