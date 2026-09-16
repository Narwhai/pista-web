import { Artist } from './artist';
import { Song } from './song';

export interface Label {
  id: number;
  name: string;
}

export interface Album {
  id?: number;
  name: string;
  artists: Artist[];
  labels?: Label[];
  year: number;
  genre?: string;
  track_count?: number;
  duration?: number | null;
  record_label?: string; // Kept for backward compatibility
  release_type?: string;
  original_date?: string;
  total_discs?: number;
  songs: Song[];
}
