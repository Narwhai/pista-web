import { Song } from './song';
import { Album } from './album';

export interface PlayHistoryEntry {
  id: number;
  played_at: string;
  play_duration?: number;
  song: Song;
}

export interface RecentAlbum {
  last_played: string;
  album: Album;
}
