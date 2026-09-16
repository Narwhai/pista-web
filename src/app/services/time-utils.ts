/**
 * Formats a playback position or duration in seconds as `m:ss`
 * (`h:mm:ss` for values over an hour). Unknown or invalid values stay explicit;
 * zero is valid for a playback position or a truly empty collection.
 */
export function formatPlaybackTime(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) {
    return 'Unknown';
  }

  const totalSeconds = Math.floor(seconds);
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }

  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Formats a value/max pair as a percentage string for range progress fills.
 * Returns `0%` for non-finite values or a non-positive max.
 */
export function formatProgressPercent(value: number, max: number | null): string {
  if (max === null || !Number.isFinite(value) || !Number.isFinite(max) || max <= 0) {
    return '0%';
  }

  const clampedValue = Math.min(Math.max(value, 0), max);
  return `${(clampedValue / max) * 100}%`;
}

/** A track/media duration must be finite and positive; legacy <= 0 is unknown. */
export function knownDuration(seconds: number | null | undefined): number | null {
  return seconds != null && Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

export function formatSongDuration(seconds: number | null): string {
  return formatPlaybackTime(knownDuration(seconds));
}

/** An exact aggregate exists only when every included duration is known. */
export function sumDurations(durations: Iterable<number | null | undefined>): number | null {
  let total = 0;
  for (const duration of durations) {
    if (duration == null || !Number.isFinite(duration) || duration < 0) {
      return null;
    }
    total += duration;
  }
  return total;
}

export function sumSongDurations(songs: readonly { duration: number | null }[]): number | null {
  return sumDurations(songs.map((song) => knownDuration(song.duration)));
}

/** Unknown durations sort after known values in either direction, never as zero. */
export function compareDurations(
  a: number | null | undefined,
  b: number | null | undefined,
  direction: 'asc' | 'desc',
): number {
  const aUnknown = a == null || !Number.isFinite(a) || a < 0;
  const bUnknown = b == null || !Number.isFinite(b) || b < 0;
  if (aUnknown && bUnknown) return 0;
  if (aUnknown) return 1;
  if (bUnknown) return -1;
  return direction === 'desc' ? b - a : a - b;
}

export function durationGroup(seconds: number | null): 'unknown' | 'short' | 'medium' | 'long' {
  const duration = knownDuration(seconds);
  if (duration === null) return 'unknown';
  if (duration < 180) return 'short';
  if (duration < 300) return 'medium';
  return 'long';
}

export function formatTotalDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) {
    return 'Unknown';
  }
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours > 0 ? `${hours} hr ${minutes} min` : `${minutes} min`;
}
