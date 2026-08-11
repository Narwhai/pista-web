import { MIN_SCROBBLE_DURATION_SECONDS, scrobbleThresholdSeconds } from './lastfm';

describe('scrobbleThresholdSeconds', () => {
  it('returns null for tracks Last.fm rejects (30 s or less)', () => {
    expect(scrobbleThresholdSeconds(0)).toBeNull();
    expect(scrobbleThresholdSeconds(25)).toBeNull();
    expect(scrobbleThresholdSeconds(MIN_SCROBBLE_DURATION_SECONDS)).toBeNull();
  });

  it('returns half the duration for tracks under 8 minutes', () => {
    expect(scrobbleThresholdSeconds(31)).toBe(15.5);
    expect(scrobbleThresholdSeconds(100)).toBe(50);
    expect(scrobbleThresholdSeconds(479)).toBe(239.5);
  });

  it('caps the threshold at 4 minutes for long tracks', () => {
    expect(scrobbleThresholdSeconds(480)).toBe(240);
    expect(scrobbleThresholdSeconds(600)).toBe(240);
    expect(scrobbleThresholdSeconds(3600)).toBe(240);
  });
});
