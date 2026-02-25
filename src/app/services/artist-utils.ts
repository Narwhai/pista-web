import { Artist } from '../_shared/models/artist';

/**
 * Formats an array of artists as a display string
 * Examples:
 *   [Artist1] -> "Artist1"
 *   [Artist1, Artist2] -> "Artist1 & Artist2"
 *   [Artist1, Artist2, Artist3] -> "Artist1, Artist2 & Artist3"
 */
export function formatArtistNames(artists: Artist[], separator: string = ' & '): string {
  if (!artists || artists.length === 0) {
    return 'Unknown Artist';
  }

  if (artists.length === 1) {
    return artists[0].name;
  }

  if (artists.length === 2) {
    return `${artists[0].name}${separator}${artists[1].name}`;
  }

  // 3 or more: "Artist1, Artist2 & Artist3"
  const allButLast = artists
    .slice(0, -1)
    .map((a) => a.name)
    .join(', ');
  const last = artists[artists.length - 1].name;
  return `${allButLast} & ${last}`;
}

/**
 * Gets the sort key for an artist array
 * For collaborations, combines all artist sort names
 */
export function getArtistSortKey(artists: Artist[]): string {
  if (!artists || artists.length === 0) {
    return '';
  }

  if (artists.length === 1) {
    return artists[0].sort_name || artists[0].name;
  }

  // For collaborations, combine sort names with " & "
  return artists.map((a) => a.sort_name || a.name).join(' & ');
}

/**
 * Gets a unique key for an artist combination (for grouping)
 * Uses sorted artist IDs to ensure same combination always gets same key
 */
export function getCollaborationKey(artists: Artist[]): string {
  if (!artists || artists.length === 0) {
    return 'unknown';
  }

  // Sort IDs to ensure consistent key regardless of artist order
  return artists
    .map((a) => a.id || 0)
    .sort((a, b) => a - b)
    .join('-');
}

/**
 * Formats featured artists for display, excluding those already in primary
 * Returns empty string if no unique featured artists
 */
export function formatFeaturedArtists(primaryArtists: Artist[], featuredArtists: Artist[]): string {
  if (!featuredArtists || featuredArtists.length === 0) {
    return '';
  }

  // Filter out any featured artists who are already in primary
  const primaryIds = new Set(primaryArtists.map((a) => a.id));
  const uniqueFeatured = featuredArtists.filter((a) => !primaryIds.has(a.id));

  if (uniqueFeatured.length === 0) {
    return '';
  }

  return formatArtistNames(uniqueFeatured, ', ');
}

/**
 * Formats song title with featured artists
 * Examples:
 *   "Track Name" (no features) -> "Track Name"
 *   "Track Name" (feat. Artist1) -> "Track Name (feat. Artist1)"
 *   "Track Name" (feat. Artist1, Artist2) -> "Track Name (feat. Artist1, Artist2)"
 */
export function formatSongTitleWithFeatures(
  title: string,
  primaryArtists: Artist[],
  featuredArtists: Artist[],
): string {
  const featuredStr = formatFeaturedArtists(primaryArtists, featuredArtists);

  if (!featuredStr) {
    return title;
  }

  return `${title} (feat. ${featuredStr})`;
}
