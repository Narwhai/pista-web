import { Injectable, signal, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Playlist, PlaylistSummary } from '../_shared/models/playlist';

@Injectable({
  providedIn: 'root',
})
export class PlaylistsService {
  private http = inject(HttpClient);
  private apiUrl = 'http://localhost:8080/api';
  private playlistsRequest: Promise<PlaylistSummary[]> | null = null;

  readonly playlists = signal<PlaylistSummary[]>([]);
  readonly playlistsLoading = signal(false);
  readonly playlistsLoaded = signal(false);

  async ensurePlaylistsLoaded(): Promise<PlaylistSummary[]> {
    if (this.playlistsLoaded()) {
      return this.playlists();
    }

    return this.fetchPlaylists();
  }

  async searchPlaylists(query: string): Promise<void> {
    if (!query) {
      await this.refreshPlaylists();
      return;
    }

    const playlists = await firstValueFrom(
      this.http.get<PlaylistSummary[]>(
        `${this.apiUrl}/playlists/search?q=${encodeURIComponent(query)}`,
      ),
    );
    this.playlists.set(playlists || []);
  }

  async refreshPlaylists(): Promise<PlaylistSummary[]> {
    return this.fetchPlaylists(true);
  }

  async getPlaylist(id: number): Promise<Playlist> {
    const playlist = await firstValueFrom(
      this.http.get<Playlist>(`${this.apiUrl}/playlists/${id}`),
    );
    this.upsertPlaylistSummary(playlist);
    return playlist;
  }

  async createPlaylist(name: string): Promise<Playlist> {
    const playlist = await firstValueFrom(
      this.http.post<Playlist>(`${this.apiUrl}/playlists`, { name }),
    );
    this.upsertPlaylistSummary(playlist);
    return playlist;
  }

  async renamePlaylist(id: number, name: string): Promise<Playlist> {
    const playlist = await firstValueFrom(
      this.http.patch<Playlist>(`${this.apiUrl}/playlists/${id}`, { name }),
    );
    this.upsertPlaylistSummary(playlist);
    return playlist;
  }

  async deletePlaylist(id: number): Promise<void> {
    await firstValueFrom(this.http.delete(`${this.apiUrl}/playlists/${id}`));
    this.removePlaylistSummary(id);
  }

  async addSongs(id: number, songIds: number[]): Promise<Playlist> {
    const playlist = await firstValueFrom(
      this.http.post<Playlist>(`${this.apiUrl}/playlists/${id}/items`, { song_ids: songIds }),
    );
    this.upsertPlaylistSummary(playlist);
    return playlist;
  }

  async removeSong(id: number, songId: number): Promise<Playlist> {
    const playlist = await firstValueFrom(
      this.http.delete<Playlist>(`${this.apiUrl}/playlists/${id}/items/${songId}`),
    );
    this.upsertPlaylistSummary(playlist);
    return playlist;
  }

  async reorderPlaylist(id: number, songIds: number[]): Promise<Playlist> {
    const playlist = await firstValueFrom(
      this.http.patch<Playlist>(`${this.apiUrl}/playlists/${id}/reorder`, { song_ids: songIds }),
    );
    this.upsertPlaylistSummary(playlist);
    return playlist;
  }

  async undoPlaylist(id: number): Promise<Playlist> {
    const playlist = await firstValueFrom(
      this.http.post<Playlist>(`${this.apiUrl}/playlists/${id}/undo`, {}),
    );
    this.upsertPlaylistSummary(playlist);
    return playlist;
  }

  async uploadCover(id: number, file: Blob): Promise<Playlist> {
    const formData = new FormData();
    formData.append('cover', file, 'playlist-cover.jpg');

    const playlist = await firstValueFrom(
      this.http.put<Playlist>(`${this.apiUrl}/playlists/${id}/cover`, formData),
    );
    this.upsertPlaylistSummary(playlist);
    return playlist;
  }

  private async fetchPlaylists(force = false): Promise<PlaylistSummary[]> {
    if (!force) {
      if (this.playlistsLoaded()) {
        return this.playlists();
      }

      if (this.playlistsRequest) {
        return this.playlistsRequest;
      }
    } else if (this.playlistsRequest) {
      return this.playlistsRequest;
    }

    this.playlistsLoading.set(true);

    const request = firstValueFrom(this.http.get<PlaylistSummary[]>(`${this.apiUrl}/playlists`))
      .then((playlists) => {
        const summaries = playlists || [];
        this.playlists.set(summaries);
        this.playlistsLoaded.set(true);
        return summaries;
      })
      .catch((error) => {
        console.error('Failed to fetch playlists', error);
        throw error;
      })
      .finally(() => {
        this.playlistsLoading.set(false);
        this.playlistsRequest = null;
      });

    this.playlistsRequest = request;
    return request;
  }

  private upsertPlaylistSummary(playlist: Playlist): void {
    if (!this.playlistsLoaded()) {
      return;
    }

    const summary = this.toPlaylistSummary(playlist);

    this.playlists.update((playlists) => {
      const index = playlists.findIndex((item) => item.id === summary.id);
      if (index === -1) {
        return [summary, ...playlists];
      }

      const next = [...playlists];
      next[index] = summary;
      return next;
    });
  }

  private removePlaylistSummary(id: number): void {
    if (!this.playlistsLoaded()) {
      return;
    }

    this.playlists.update((playlists) => playlists.filter((playlist) => playlist.id !== id));
  }

  private toPlaylistSummary(playlist: Playlist): PlaylistSummary {
    return {
      id: playlist.id,
      name: playlist.name,
      item_count: playlist.item_count,
      duration: playlist.duration,
      cover_album_ids: this.getCoverAlbumIds(playlist),
      has_custom_cover: playlist.has_custom_cover,
      created_at: playlist.created_at,
      updated_at: playlist.updated_at,
    };
  }

  private getCoverAlbumIds(playlist: Playlist): number[] {
    const albumIds: number[] = [];
    const seen = new Set<number>();

    for (const item of playlist.items ?? []) {
      const albumId = item.song.album_id;
      if (seen.has(albumId)) {
        continue;
      }

      seen.add(albumId);
      albumIds.push(albumId);

      if (albumIds.length === 4) {
        break;
      }
    }

    return albumIds;
  }
}
