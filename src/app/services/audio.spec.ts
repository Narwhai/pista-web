import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import type { Song } from '../_shared/models/song';
import { AudioService } from './audio';
import { LastfmService } from './lastfm';
import { PlayHistoryService } from './play-history';

class MockAudio extends EventTarget {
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
    this.dispatchEvent(new Event('playing'));
  });

  readonly pause = vi.fn(() => {
    this.paused = true;
    this.dispatchEvent(new Event('pause'));
  });
}

describe('AudioService', () => {
  let service: AudioService;
  let mockAudio: MockAudio;
  let lastfmService: LastfmService;
  let playHistoryService: PlayHistoryService;
  let scheduledAnimationFrame: FrameRequestCallback | null;

  beforeEach(() => {
    scheduledAnimationFrame = null;
    mockAudio = new MockAudio();

    // Use a regular function (not arrow) so it can be called with `new`
    vi.stubGlobal(
      'Audio',
      vi.fn(function (this: MockAudio) {
        Object.setPrototypeOf(mockAudio, MockAudio.prototype);
        return mockAudio;
      }),
    );
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((callback: FrameRequestCallback) => {
        scheduledAnimationFrame = callback;
        return 1;
      }),
    );
    vi.stubGlobal('cancelAnimationFrame', vi.fn());

    const historyMock = {
      recordPlay: vi.fn<PlayHistoryService['recordPlay']>().mockResolvedValue(undefined),
    } satisfies Pick<PlayHistoryService, 'recordPlay'>;
    const lastfmMock = {
      nowPlaying: vi.fn<LastfmService['nowPlaying']>(),
      scrobble: vi.fn<LastfmService['scrobble']>(),
    } satisfies Pick<LastfmService, 'nowPlaying' | 'scrobble'>;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PlayHistoryService, useValue: historyMock },
        { provide: LastfmService, useValue: lastfmMock },
      ],
    });
    service = TestBed.inject(AudioService);
    lastfmService = TestBed.inject(LastfmService);
    playHistoryService = TestBed.inject(PlayHistoryService);
  });

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should seed the duration and reset the current time when playing a song', async () => {
    const song = createSong({ id: 42, duration: 245 });
    service.currentTime.set(18);

    service.playSong(song);
    await Promise.resolve();

    expect(service.currentSong()).toEqual(song);
    expect(service.currentTime()).toBe(0);
    expect(service.duration()).toBe(245);
    expect(mockAudio.src).toBe('http://localhost:8080/api/stream/42');
    expect(mockAudio.load).toHaveBeenCalledOnce();
  });

  it('should update the visible time immediately while seeking', () => {
    service.duration.set(180);

    service.seek(12.5);
    expect(mockAudio.currentTime).toBe(12.5);
    expect(service.currentTime()).toBe(12.5);

    service.seek(999);
    expect(mockAudio.currentTime).toBe(180);
    expect(service.currentTime()).toBe(180);
  });

  it('should sync playback progress on animation frames while playing', async () => {
    await service.play();
    mockAudio.currentTime = 27.75;

    scheduledAnimationFrame?.(16);

    expect(service.isPlaying()).toBe(true);
    expect(service.currentTime()).toBe(27.75);
  });

  it('should send a now-playing update when a song starts', () => {
    const nowPlaying = vi.spyOn(lastfmService, 'nowPlaying').mockImplementation(() => {});

    service.playSong(createSong({ id: 42 }));

    expect(nowPlaying).toHaveBeenCalledWith(42);
  });

  it('should pass the playback start time when recording a listen', async () => {
    // Fake only Date so the requestAnimationFrame stub above keeps working.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-08-10T20:00:00Z'));
    const recordPlay = vi.spyOn(playHistoryService, 'recordPlay').mockResolvedValue(undefined);

    service.playSong(createSong({ id: 42, duration: 245 }));
    await service.play();
    mockAudio.currentTime = 30;
    scheduledAnimationFrame?.(16);

    const expectedPlayedAt = Math.floor(new Date('2026-08-10T20:00:00Z').getTime() / 1000);
    expect(recordPlay).toHaveBeenCalledWith(42, expectedPlayedAt);
    vi.useRealTimers();
  });

  it('should scrobble at half the duration for tracks under 8 minutes', async () => {
    const scrobble = vi.spyOn(lastfmService, 'scrobble').mockImplementation(() => {});

    service.playSong(createSong({ id: 42, duration: 100 }));
    await service.play();

    // 30 s: play-history threshold, but not yet the 50 s scrobble threshold.
    mockAudio.currentTime = 30;
    scheduledAnimationFrame?.(16);
    expect(scrobble).not.toHaveBeenCalled();

    mockAudio.currentTime = 50;
    scheduledAnimationFrame?.(16);
    expect(scrobble).toHaveBeenCalledOnce();
    expect(scrobble).toHaveBeenCalledWith(42, expect.any(Number));
  });

  it('should scrobble at 4 minutes for long tracks', async () => {
    const scrobble = vi.spyOn(lastfmService, 'scrobble').mockImplementation(() => {});

    service.playSong(createSong({ id: 42, duration: 600 }));
    await service.play();

    mockAudio.currentTime = 239;
    scheduledAnimationFrame?.(16);
    expect(scrobble).not.toHaveBeenCalled();

    mockAudio.currentTime = 240;
    scheduledAnimationFrame?.(16);
    expect(scrobble).toHaveBeenCalledOnce();
  });

  it('should scrobble only once per song play', async () => {
    const scrobble = vi.spyOn(lastfmService, 'scrobble').mockImplementation(() => {});

    service.playSong(createSong({ id: 42, duration: 100 }));
    await service.play();

    mockAudio.currentTime = 55;
    scheduledAnimationFrame?.(16);
    mockAudio.currentTime = 70;
    scheduledAnimationFrame?.(16);

    expect(scrobble).toHaveBeenCalledOnce();
  });

  it('keeps catalog duration unknown while using native metadata for seeking, not scrobbling', async () => {
    service.playSong(createSong({ duration: null }));
    await service.play();
    expect(service.duration()).toBeNull();

    mockAudio.duration = 180;
    mockAudio.dispatchEvent(new Event('loadedmetadata'));
    expect(service.duration()).toBe(180);
    service.seek(90);
    expect(service.currentTime()).toBe(90);
    expect(mockAudio.currentTime).toBe(90);

    mockAudio.dispatchEvent(new Event('timeupdate'));
    expect(lastfmService.scrobble).not.toHaveBeenCalled();
    expect(lastfmService.nowPlaying).not.toHaveBeenCalled();
    expect(playHistoryService.recordPlay).toHaveBeenCalledOnce();
  });

  it('does not clamp an unknown-duration seek to zero or persist an invalid seek', () => {
    service.playSong(createSong({ duration: null }));
    mockAudio.duration = NaN;
    mockAudio.dispatchEvent(new Event('loadedmetadata'));
    service.seek(75);
    expect(mockAudio.currentTime).toBe(75);
    expect(service.duration()).toBeNull();
    service.seek(NaN);
    expect(mockAudio.currentTime).toBe(75);
    expect(service.currentTime()).toBe(75);
  });

  it('should never scrobble tracks of 30 seconds or less', () => {
    const scrobble = vi.spyOn(lastfmService, 'scrobble').mockImplementation(() => {});
    vi.spyOn(playHistoryService, 'recordPlay').mockResolvedValue(undefined);

    service.playSong(createSong({ id: 42, duration: 25 }));
    mockAudio.currentTime = 25;
    mockAudio.dispatchEvent(new Event('ended'));

    expect(scrobble).not.toHaveBeenCalled();
  });
});

function createSong(overrides: Partial<Song> = {}): Song {
  return {
    id: 1,
    path: '/music/example.mp3',
    title: 'Example Song',
    album_id: 1,
    album: 'Example Album',
    primary_artists: [{ id: 10, name: 'Primary Artist' }],
    featured_artists: [],
    year: 2024,
    genre: 'Electronic',
    track_number: 1,
    duration: 123,
    created_at: '2024-01-01T00:00:00Z',
    ...overrides,
  };
}
