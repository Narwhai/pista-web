import { runMediaChecks, type SpikeTrack } from './media-checks';

const tracks: SpikeTrack[] = [0, 1].map((id) => ({
  id,
  name: `synthetic-${id}.flac`,
  url: `data:audio/flac;base64,c3ludGhldGljLSR7aWR9`,
  content_type: 'audio/flac',
  size: 100,
  duration: null,
  duration_error: 'ffprobe is not installed',
}));

describe('native media qualification runner', () => {
  let audio: HTMLAudioElement;
  let controller: AbortController;

  beforeEach(() => {
    vi.useFakeTimers();
    audio = document.createElement('audio');
    controller = new AbortController();
    vi.spyOn(audio, 'load').mockImplementation(() => {
      audio.currentTime = 0;
    });
    vi.spyOn(audio, 'play').mockResolvedValue();
    vi.spyOn(audio, 'pause').mockImplementation(() => {});
    vi.spyOn(audio, 'duration', 'get').mockReturnValue(30);
    vi.spyOn(audio, 'paused', 'get').mockReturnValue(false);
    vi.spyOn(audio, 'seeking', 'get').mockReturnValue(false);
    vi.spyOn(audio, 'ended', 'get').mockReturnValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  async function emit(event: string): Promise<void> {
    audio.dispatchEvent(new Event(event));
    await Promise.resolve();
  }

  async function finishTrack(): Promise<void> {
    audio.currentTime = 0.3;
    await emit('timeupdate');
    expect(audio.currentTime).toBe(19.5);
    await emit('seeked');
    expect(audio.currentTime).toBe(6);
    await emit('seeked');
    expect(audio.currentTime).toBe(29.75);
    await emit('ended');
  }

  it('requires actual seeked events and transitions on the same element after ended', async () => {
    const progress = vi.fn();
    const pending = runMediaChecks(audio, tracks, progress, controller.signal);
    // The initial play call must remain synchronous with the user's click.
    expect(audio.play).toHaveBeenCalledOnce();
    audio.currentTime = 0.3;
    await emit('timeupdate');
    expect(audio.currentTime).toBe(19.5);
    await emit('timeupdate');
    expect(progress).toHaveBeenLastCalledWith('Seeking forward: synthetic-0.flac');
    expect(audio.play).toHaveBeenCalledOnce();
    await emit('seeked');
    expect(audio.currentTime).toBe(6);
    await emit('seeked');
    expect(audio.currentTime).toBe(29.75);
    await emit('ended');
    expect(audio.play).toHaveBeenCalledTimes(2);
    await finishTrack();
    const results = await pending;
    expect(results).toEqual([
      {
        id: 0,
        duration: 30,
        played: true,
        seek_forward: true,
        seek_backward: true,
        ended: true,
        transition_from_previous: null,
        error: '',
      },
      {
        id: 1,
        duration: 30,
        played: true,
        seek_forward: true,
        seek_backward: true,
        ended: true,
        transition_from_previous: true,
        error: '',
      },
    ]);
    expect(audio.pause).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('reports rejected playback and does not claim a successful transition from it', async () => {
    vi.mocked(audio.play).mockRejectedValueOnce(new Error('User gesture required'));
    const pending = runMediaChecks(audio, tracks, vi.fn(), controller.signal);
    await vi.advanceTimersByTimeAsync(0);
    expect(audio.play).toHaveBeenCalledTimes(2);
    await finishTrack();
    const results = await pending;
    expect(results[0]).toMatchObject({ played: false, error: 'User gesture required' });
    expect(results[1]).toMatchObject({ ended: true, transition_from_previous: false });
  });

  it('times out instead of inferring playback from a resolved play promise', async () => {
    const pending = runMediaChecks(audio, tracks.slice(0, 1), vi.fn(), controller.signal);
    await vi.advanceTimersByTimeAsync(10000);
    expect(await pending).toMatchObject([
      { played: false, error: 'playback: timed out after 10 seconds' },
    ]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cancels without starting the next track and cleans up the pending timer', async () => {
    const pending = runMediaChecks(audio, tracks, vi.fn(), controller.signal);
    const rejected = expect(pending).rejects.toThrow('Media qualification cancelled.');
    controller.abort();
    await rejected;
    expect(audio.play).toHaveBeenCalledOnce();
    expect(audio.pause).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not fabricate a seekable duration from unavailable native metadata', async () => {
    vi.spyOn(audio, 'duration', 'get').mockReturnValue(NaN);
    const pending = runMediaChecks(audio, tracks.slice(0, 1), vi.fn(), controller.signal);
    audio.currentTime = 0.3;
    await emit('timeupdate');
    expect(await pending).toMatchObject([
      {
        played: true,
        duration: null,
        seek_forward: false,
        error: expect.stringContaining('duration'),
      },
    ]);
  });
});
