import { Song } from './song';

export type QueueKind = 'draft' | 'saved';
export type QueueItemPlacement = 'end' | 'next' | 'after' | 'anchor';

export interface QueueSummary {
  id: number;
  kind: QueueKind;
  name: string | null;
  is_main: boolean;
  source_kind: string | null;
  source_id: number | null;
  source_display: string | null;
  item_count: number;
  duration: number | null;
  history_count: number;
  content_revision: number;
  created_at: string;
  updated_at: string;
  last_activity_at: string;
  saved_at: string | null;
  is_active: boolean;
}

export interface QueueEntry {
  entry_id: number;
  position: number;
  song: Song;
}

export interface Queue extends QueueSummary {
  entries: QueueEntry[];
  resume_position_ms: number;
}

export interface CreateDraftQueueRequest {
  source_kind: string;
  source_id?: number;
  source_display?: string;
  song_ids: number[];
  start_index?: number;
}

export interface QueuePreviousResult {
  queue: Queue;
  restored: boolean;
}
