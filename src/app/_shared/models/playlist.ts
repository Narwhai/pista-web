import { Song } from './song';

export interface PlaylistSummary {
  id: number;
  name: string;
  item_count: number;
  duration: number | null;
  cover_album_ids: number[];
  has_custom_cover: boolean;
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
  duration: number | null;
  has_custom_cover: boolean;
  created_at: string;
  updated_at: string;
}
