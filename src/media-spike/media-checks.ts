export interface SpikeTrack {
  id: number;
  name: string;
  url: string;
  content_type: string;
  size: number;
  duration: number | null;
  duration_error: string;
}

export interface TrackResult {
  id: number;
  duration: number | null;
  played: boolean;
  seek_forward: boolean;
  seek_backward: boolean;
  ended: boolean;
  transition_from_previous: boolean | null;
  error: string;
}

/** Observe real native media events with a bound; never infer success from canPlayType. */
function step(
  audio: HTMLAudioElement,
  label: string,
  event: 'timeupdate' | 'seeked' | 'ended',
  ready: () => boolean,
  action: () => void | Promise<void>,
  signal: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      audio.removeEventListener(event, check);
      audio.removeEventListener('error', failMedia);
      signal.removeEventListener('abort', abort);
    };
    const fail = (error: unknown) => {
      cleanup();
      reject(error);
    };
    const check = () => {
      if (ready()) {
        cleanup();
        resolve();
      }
    };
    const failMedia = () => {
      const error = audio.error;
      fail(new Error(`${label}: media error ${error?.code}: ${error?.message}`));
    };
    const abort = () => fail(new Error(`${label}: cancelled`));
    const timer = setTimeout(() => fail(new Error(`${label}: timed out after 10 seconds`)), 10000);
    audio.addEventListener(event, check);
    audio.addEventListener('error', failMedia);
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) {
      abort();
      return;
    }
    try {
      // Calling play synchronously here preserves a user's initial click gesture.
      // Assigning currentTime is not proof of seeking; wait for the native event.
      Promise.resolve(action()).catch(fail);
    } catch (error: unknown) {
      fail(error);
    }
  });
}

/** Same HTML5 media primitive as browser playback, without library/queue side effects. */
export async function runMediaChecks(
  audio: HTMLAudioElement,
  tracks: readonly SpikeTrack[],
  progress: (message: string) => void,
  signal: AbortSignal,
): Promise<TrackResult[]> {
  const results: TrackResult[] = [];
  for (const [index, track] of tracks.entries()) {
    const result: TrackResult = {
      id: track.id,
      duration: null,
      played: false,
      seek_forward: false,
      seek_backward: false,
      ended: false,
      transition_from_previous: null,
      error: '',
    };
    try {
      progress(`Playing ${track.name}`);
      await step(
        audio,
        'playback',
        'timeupdate',
        () => !audio.paused && audio.currentTime > 0.2,
        () => {
          audio.src = track.url;
          audio.load();
          return audio.play();
        },
        signal,
      );
      result.played = true;
      if (index > 0) result.transition_from_previous = results[index - 1]?.ended === true;
      const duration = audio.duration;
      if (!Number.isFinite(duration) || duration < 4) {
        throw new Error(
          'Seeking checks require a native-reported duration of at least four seconds.',
        );
      }
      result.duration = duration;
      for (const [direction, target] of [
        ['forward', duration * 0.65],
        ['backward', duration * 0.2],
      ] satisfies [string, number][]) {
        progress(`Seeking ${direction}: ${track.name}`);
        await step(
          audio,
          `seek ${direction}`,
          'seeked',
          () => !audio.seeking && Math.abs(audio.currentTime - target) < 0.75,
          () => {
            audio.currentTime = target;
          },
          signal,
        );
        if (direction === 'forward') result.seek_forward = true;
        else result.seek_backward = true;
      }
      progress(`Waiting for ended → next track: ${track.name}`);
      await step(
        audio,
        'ended',
        'ended',
        () => audio.ended,
        () => {
          audio.currentTime = duration - 0.25;
        },
        signal,
      );
      result.ended = true;
      // The next iteration starts only after a real ended event. It switches src
      // and calls play on the SAME element, exercising automatic track transitions.
    } catch (error: unknown) {
      result.error = error instanceof Error ? error.message : String(error);
      audio.pause();
    }
    results.push(result);
    if (signal.aborted) throw new Error('Media qualification cancelled.');
  }
  audio.pause();
  return results;
}
