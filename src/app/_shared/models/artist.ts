export interface Artist {
  id: number;
  name: string;
  sort_name?: string;
  album_count?: number;
  song_count?: number; // Keep for backward compatibility
  primary_song_count?: number;
  featured_song_count?: number;
  producer_song_count?: number;
  engineer_song_count?: number;
  duration?: number | null;
}
