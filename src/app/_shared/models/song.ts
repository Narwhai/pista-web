export interface Song {
  id: number;
  path: string;
  title: string;
  artist: string;
  album_artist: string;
  artist_sort: string;
  artists: Array<string>;
  album: string;
  genre: string;
  year: number;
  track_number: number;
  duration: number;
  created_at: string;
}
