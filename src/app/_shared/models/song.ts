import { Artist } from './artist';

export interface Song {
  id: number;
  path: string;
  title: string;
  album_id: number;
  album: string;
  primary_artists: Artist[];
  featured_artists: Artist[];
  producers?: Artist[];
  engineers?: Artist[];
  composers?: Artist[];
  lyricists?: Artist[];
  disc_number?: number;
  total_discs?: number;
  original_date?: string;
  record_label?: string;
  release_type?: string;
  year: number;
  genre: string;
  track_number: number;
  duration: number;
  created_at: string;
}
