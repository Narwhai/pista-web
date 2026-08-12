import { Injectable, signal, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Song } from '../_shared/models/song';

// export interface Song {
//   id: number;
//   path: string;
//   title: string;
//   artist: string;
//   album_artist: string;
//   artist_sort: string;
//   artists: string;
//   album: string;
//   genre: string;
//   year: number;
//   track_number: number;
//   duration: number;
//   created_at: string;
// }

@Injectable({
  providedIn: 'root',
})
export class LibraryService {
  private http = inject(HttpClient);

  private apiUrl = 'http://localhost:8080/api';

  songs = signal<Song[]>([]);

  constructor() {
    this.refreshLibrary();
  }

  async refreshLibrary() {
    try {
      const songs = await firstValueFrom(this.http.get<Song[]>(`${this.apiUrl}/songs`));
      this.songs.set(songs || []);
    } catch (error) {
      console.error('Failed to fetch library', error);
    }
  }

  async scanLibrary(path: string) {
    await firstValueFrom(this.http.post(`${this.apiUrl}/scan`, { path }));
    // Poll or wait for completion? For now just refresh after a delay or let user trigger refresh
    setTimeout(() => this.refreshLibrary(), 2000);
  }

  async search(query: string) {
    if (!query) {
      return this.refreshLibrary();
    }
    const songs = await this.searchSongs(query);
    this.songs.set(songs);
  }

  /**
   * Searches songs without mutating the library `songs` signal.
   * Used by the mobile search overlay, which keeps its results local.
   */
  async searchSongs(query: string): Promise<Song[]> {
    const songs = await firstValueFrom(
      this.http.get<Song[]>(`${this.apiUrl}/search?q=${encodeURIComponent(query)}`),
    );
    return songs || [];
  }
}
