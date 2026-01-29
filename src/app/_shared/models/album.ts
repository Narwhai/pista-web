import { Artist } from './artist';
import { Song } from './song';

export interface Album {
  id?: number;
  name: string;
  artists: Artist[];
  year: number;
  genre?: string;
  track_count?: number;
  duration?: number;
  songs: Song[];
}
