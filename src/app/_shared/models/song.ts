import { Artist } from './artist';

export interface Song {
  id: number;
  path: string;
  title: string;
  album_id: number;
  album: string;
  primary_artists: Artist[];
  featured_artists: Artist[];
  year: number;
  genre: string;
  track_number: number;
  duration: number;
  created_at: string;
}
