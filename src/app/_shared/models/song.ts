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
  languages?: string[];
  release_country?: string;
  bpm?: number;
  bpm_source?: 'tag' | 'aubio' | 'manual';
  play_count?: number;
  year: number;
  genre: string;
  track_number: number;
  duration: number | null;
  created_at: string;
}

export interface CreditEntry {
  song: Song;
  roles: ('featured' | 'producer' | 'engineer' | 'composer' | 'lyricist')[];
}

export interface AlbumCredit {
  album: {
    id: number;
    name: string;
    year: number;
    artists: Artist[];
    genre?: string;
  };
  songs: Song[];
  roles: ('featured' | 'producer' | 'engineer' | 'composer' | 'lyricist')[];
}
