/**
 * Centralized artwork URL builder with optional resizing support.
 *
 * All artwork endpoints on the backend accept an optional `?size=<px>` query
 * parameter. When provided, the server returns a down-scaled JPEG cached on
 * disk. Sizes are rounded up to 50 px increments (max 500 px).
 *
 * Use the `ARTWORK_SIZE` constants to pick the right bucket for each UI
 * surface instead of hard-coding magic numbers.
 */

const API_BASE = 'http://localhost:8080/api';

/** Pre-defined size buckets that match common UI render sizes. */
export const ARTWORK_SIZE = {
  /** 48 px – player bar, compact album cards, tracklist cover column */
  THUMB: 50,
  /** 64–100 px – playlist list thumbnails, small grid cells */
  SMALL: 150,
  /** ~144 px – medium album-tracklist headers, playlist grid cells */
  MEDIUM: 200,
  /** ~192 px – large album-tracklist headers */
  LARGE: 250,
  /** ~224 px – album-view hero image */
  HEADER: 300,
  /** ~250-300 px – album cards in grid layouts */
  CARD: 500,
} as const;

export type ArtworkSizePx = (typeof ARTWORK_SIZE)[keyof typeof ARTWORK_SIZE];

/**
 * Build a URL for album artwork by album ID.
 * @param albumId  Database album ID
 * @param size     Optional target pixel size (50 px bucket)
 */
export function albumArtworkUrl(albumId: number, size?: number): string {
  const base = `${API_BASE}/album-artwork/${albumId}`;
  return size ? `${base}?size=${size}` : base;
}

/**
 * Build a URL for per-song embedded artwork.
 * @param songId  Database song ID
 * @param size    Optional target pixel size (50 px bucket)
 */
export function songArtworkUrl(songId: number, size?: number): string {
  const base = `${API_BASE}/artwork/${songId}`;
  return size ? `${base}?size=${size}` : base;
}

/**
 * Build a URL for a playlist's custom cover image.
 * @param playlistId  Database playlist ID
 * @param size        Optional target pixel size (50 px bucket)
 */
export function playlistCoverUrl(playlistId: number, size?: number): string {
  const base = `${API_BASE}/playlists/${playlistId}/cover`;
  return size ? `${base}?size=${size}` : base;
}
