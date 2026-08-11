import { Injectable, signal, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { PlayHistoryEntry, RecentAlbum } from '../_shared/models/play-history';

@Injectable({
  providedIn: 'root',
})
export class PlayHistoryService {
  private http = inject(HttpClient);
  private apiUrl = 'http://localhost:8080/api';

  readonly recentSongs = signal<PlayHistoryEntry[]>([]);
  readonly recentAlbums = signal<RecentAlbum[]>([]);
  readonly history = signal<PlayHistoryEntry[]>([]);

  /**
   * Records a listen event for the given song on the backend.
   * playedAt is the playback start time (unix seconds).
   */
  async recordPlay(songId: number, playedAt: number): Promise<void> {
    try {
      await firstValueFrom(
        this.http.post(`${this.apiUrl}/play-history`, { song_id: songId, played_at: playedAt }),
      );
    } catch (error) {
      console.error('Failed to record play', error);
    }
  }

  /** Fetches the N most recently played songs and updates the recentSongs signal. */
  async loadRecentSongs(limit = 5): Promise<void> {
    try {
      const entries = await firstValueFrom(
        this.http.get<PlayHistoryEntry[]>(
          `${this.apiUrl}/play-history/recent-songs?limit=${limit}`,
        ),
      );
      this.recentSongs.set(entries ?? []);
    } catch (error) {
      console.error('Failed to load recent songs', error);
    }
  }

  /** Fetches the N most recently played albums (deduplicated) and updates the recentAlbums signal. */
  async loadRecentAlbums(limit = 5): Promise<void> {
    try {
      const albums = await firstValueFrom(
        this.http.get<RecentAlbum[]>(
          `${this.apiUrl}/play-history/recent-albums?limit=${limit}`,
        ),
      );
      this.recentAlbums.set(albums ?? []);
    } catch (error) {
      console.error('Failed to load recent albums', error);
    }
  }

  /** Fetches paginated play history and updates the history signal. */
  async loadHistory(limit = 100, offset = 0): Promise<void> {
    try {
      const entries = await firstValueFrom(
        this.http.get<PlayHistoryEntry[]>(
          `${this.apiUrl}/play-history?limit=${limit}&offset=${offset}`,
        ),
      );
      if (offset === 0) {
        this.history.set(entries ?? []);
      } else {
        this.history.update((prev) => [...prev, ...(entries ?? [])]);
      }
    } catch (error) {
      console.error('Failed to load play history', error);
    }
  }
}
