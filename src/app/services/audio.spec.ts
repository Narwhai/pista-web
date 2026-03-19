import { TestBed } from '@angular/core/testing';

import type { Song } from '../_shared/models/song';
import { AudioService } from './audio';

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

    TestBed.configureTestingModule({});
    service = TestBed.inject(AudioService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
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
