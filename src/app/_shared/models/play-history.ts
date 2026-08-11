import { Song } from './song';
import { Album } from './album';

export type ScrobbleStatus = 'pending' | 'scrobbled' | 'failed';

export interface PlayHistoryEntry {
  id: number;
  played_at: string;
  play_duration?: number;
  scrobble_status?: ScrobbleStatus;
  song: Song;
}

export interface RecentAlbum {
  last_played: string;
  album: Album;
}
