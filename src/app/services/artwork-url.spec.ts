import { describe, it, expect } from 'vitest';
import {
  albumArtworkUrl,
  songArtworkUrl,
  playlistCoverUrl,
  ARTWORK_SIZE,
} from './artwork-url';

describe('artwork-url', () => {
  describe('albumArtworkUrl', () => {
    it('returns base URL without size when size is omitted', () => {
      expect(albumArtworkUrl(42)).toBe('http://localhost:8080/api/album-artwork/42');
    });

    it('appends ?size= when a size is provided', () => {
      expect(albumArtworkUrl(7, 250)).toBe('http://localhost:8080/api/album-artwork/7?size=250');
    });

    it('works with size 0 (treated as no size)', () => {
      expect(albumArtworkUrl(1, 0)).toBe('http://localhost:8080/api/album-artwork/1');
    });
  });

  describe('songArtworkUrl', () => {
    it('returns base URL without size', () => {
      expect(songArtworkUrl(99)).toBe('http://localhost:8080/api/artwork/99');
    });

    it('appends ?size= when provided', () => {
      expect(songArtworkUrl(99, 50)).toBe('http://localhost:8080/api/artwork/99?size=50');
    });
  });

  describe('playlistCoverUrl', () => {
    it('returns base URL without size', () => {
      expect(playlistCoverUrl(3)).toBe('http://localhost:8080/api/playlists/3/cover');
    });

    it('appends ?size= when provided', () => {
      expect(playlistCoverUrl(3, 100)).toBe('http://localhost:8080/api/playlists/3/cover?size=100');
    });
  });

  describe('ARTWORK_SIZE constants', () => {
    it('has expected bucket values', () => {
      expect(ARTWORK_SIZE.THUMB).toBe(50);
      expect(ARTWORK_SIZE.SMALL).toBe(150);
      expect(ARTWORK_SIZE.MEDIUM).toBe(200);
      expect(ARTWORK_SIZE.LARGE).toBe(250);
      expect(ARTWORK_SIZE.HEADER).toBe(300);
      expect(ARTWORK_SIZE.CARD).toBe(500);
    });

    it('all values are multiples of 50', () => {
      for (const value of Object.values(ARTWORK_SIZE)) {
        expect(value % 50).toBe(0);
      }
    });

    it('all values are <= 500', () => {
      for (const value of Object.values(ARTWORK_SIZE)) {
        expect(value).toBeLessThanOrEqual(500);
      }
    });
  });
});
