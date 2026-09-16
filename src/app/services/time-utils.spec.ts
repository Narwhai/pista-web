import {
  compareDurations,
  durationGroup,
  formatPlaybackTime,
  formatSongDuration,
  formatTotalDuration,
  knownDuration,
  sumDurations,
  sumSongDurations,
} from './time-utils';

describe('duration semantics', () => {
  it('distinguishes unknown tracks from a zero playback position or empty collection', () => {
    expect(formatPlaybackTime(0)).toBe('0:00');
    expect(formatSongDuration(0)).toBe('Unknown');
    expect(formatSongDuration(null)).toBe('Unknown');
    expect(formatTotalDuration(null)).toBe('Unknown');
    expect(formatTotalDuration(0)).toBe('0 min');
    expect(formatSongDuration(125)).toBe('2:05');
    expect(formatPlaybackTime(3661)).toBe('1:01:01');
  });

  it('never presents an incomplete sum as an exact duration', () => {
    expect(sumSongDurations([])).toBe(0);
    expect(sumSongDurations([{ duration: 60 }, { duration: 120 }])).toBe(180);
    expect(sumSongDurations([{ duration: 60 }, { duration: null }])).toBeNull();
    expect(sumSongDurations([{ duration: 0 }])).toBeNull();
    expect(sumDurations([0, 60])).toBe(60);
    expect(sumDurations([60, undefined])).toBeNull();
  });

  it('keeps legacy and invalid durations unknown', () => {
    for (const value of [null, undefined, 0, -1, NaN, Infinity]) {
      expect(knownDuration(value)).toBeNull();
    }
    expect(knownDuration(12.5)).toBe(12.5);
  });

  it('groups unknown durations separately, with exact range boundaries', () => {
    expect(durationGroup(null)).toBe('unknown');
    expect(durationGroup(0)).toBe('unknown');
    expect(durationGroup(179)).toBe('short');
    expect(durationGroup(180)).toBe('medium');
    expect(durationGroup(300)).toBe('long');
  });

  it('sorts unknown durations last in both directions without treating them as zero', () => {
    const durations = [null, 180, 0, 60];
    expect([...durations].sort((a, b) => compareDurations(a, b, 'asc'))).toEqual([
      0,
      60,
      180,
      null,
    ]);
    expect([...durations].sort((a, b) => compareDurations(a, b, 'desc'))).toEqual([
      180,
      60,
      0,
      null,
    ]);
  });
});
