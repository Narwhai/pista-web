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

  playlists = signal<PlaylistSummary[]>([]);

  async refreshPlaylists() {
    try {
      const playlists = await firstValueFrom(
        this.http.get<PlaylistSummary[]>(`${this.apiUrl}/playlists`),
      );
      this.playlists.set(playlists || []);
    } catch (error) {
      console.error('Failed to fetch playlists', error);
    }
  }

  async getPlaylist(id: number): Promise<Playlist> {
    return firstValueFrom(this.http.get<Playlist>(`${this.apiUrl}/playlists/${id}`));
  }

  async createPlaylist(name: string): Promise<Playlist> {
    return firstValueFrom(this.http.post<Playlist>(`${this.apiUrl}/playlists`, { name }));
  }

  async renamePlaylist(id: number, name: string): Promise<Playlist> {
    return firstValueFrom(this.http.patch<Playlist>(`${this.apiUrl}/playlists/${id}`, { name }));
  }

  async deletePlaylist(id: number): Promise<void> {
    await firstValueFrom(this.http.delete(`${this.apiUrl}/playlists/${id}`));
  }

  async addSongs(id: number, songIds: number[]): Promise<Playlist> {
    return firstValueFrom(
      this.http.post<Playlist>(`${this.apiUrl}/playlists/${id}/items`, { song_ids: songIds }),
    );
  }

  async removeSong(id: number, songId: number): Promise<Playlist> {
    return firstValueFrom(
      this.http.delete<Playlist>(`${this.apiUrl}/playlists/${id}/items/${songId}`),
    );
  }

  async reorderPlaylist(id: number, songIds: number[]): Promise<Playlist> {
    return firstValueFrom(
      this.http.patch<Playlist>(`${this.apiUrl}/playlists/${id}/reorder`, { song_ids: songIds }),
    );
  }

  async undoPlaylist(id: number): Promise<Playlist> {
    return firstValueFrom(this.http.post<Playlist>(`${this.apiUrl}/playlists/${id}/undo`, {}));
  }

  async uploadCover(id: number, file: Blob): Promise<Playlist> {
    const formData = new FormData();
    formData.append('cover', file, 'playlist-cover.jpg');
    return firstValueFrom(this.http.put<Playlist>(`${this.apiUrl}/playlists/${id}/cover`, formData));
  }
}
