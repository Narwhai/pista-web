import { Song } from './song';

export interface PlaylistSummary {
  id: number;
  name: string;
  item_count: number;
  duration: number;
  cover_album_ids: number[];
  created_at: string;
  updated_at: string;
}

export interface PlaylistItem {
  position: number;
  song: Song;
}

export interface Playlist {
  id: number;
  name: string;
  items: PlaylistItem[];
  item_count: number;
  duration: number;
  created_at: string;
  updated_at: string;
}
