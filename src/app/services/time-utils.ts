/**
 * Formats a playback position or duration in seconds as `m:ss`
 * (`h:mm:ss` for values over an hour). Non-finite and negative values
 * render as `0:00`.
 */
export function formatPlaybackTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return '0:00';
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
export function formatProgressPercent(value: number, max: number): string {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) {
    return '0%';
  }

  const clampedValue = Math.min(Math.max(value, 0), max);
  return `${(clampedValue / max) * 100}%`;
}
