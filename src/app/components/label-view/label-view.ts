import { Component, effect, inject, input, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Router } from '@angular/router';

import { Album, Label } from '../../_shared/models/album';
import { formatArtistNames } from '../../services/artist-utils';

@Component({
  selector: 'app-label-view',
  standalone: true,
  imports: [],
  templateUrl: './label-view.html',
  styleUrl: './label-view.css'
})
export class LabelViewComponent {
  private http = inject(HttpClient);
  private router = inject(Router);

  // Route parameter
  name = input.required<string>();

  // Component state
  label = signal<string>('');
  albums = signal<Album[]>([]);
  loading = signal(true);
  error = signal<string | null>(null);

  // Expose utility functions to template
  formatArtistNames = formatArtistNames;

  private apiUrl = 'http://localhost:8080/api';

  constructor() {
    // Watch for route param changes and reload data
    effect(() => {
      const name = this.name();
      if (name) {
        this.loadAlbums();
      }
    });
  }

  async loadAlbums() {
    this.loading.set(true);
    this.error.set(null);

    try {
      const labelName = decodeURIComponent(this.name());
      this.label.set(labelName);

      const albums = await firstValueFrom(
        this.http.get<Album[]>(`${this.apiUrl}/labels/${encodeURIComponent(labelName)}/albums`)
      );
      this.albums.set(albums || []);
    } catch (err) {
      console.error('Failed to load label albums:', err);
      this.error.set('Failed to load albums for this label');
    } finally {
      this.loading.set(false);
    }
  }

  getAlbumArtworkUrl(albumId: number | undefined): string {
    if (!albumId) return '';
    return `http://localhost:8080/api/album-artwork/${albumId}`;
  }

  goToAlbum(album: Album) {
    if (album.id) {
      this.router.navigate(['/album', album.id]);
    }
  }

  navigateToArtist(artistName: string, event?: Event) {
    if (event) {
      event.stopPropagation();
    }
    this.router.navigate(['/artist', artistName]);
  }

  goBack() {
    this.router.navigate(['/']);
  }

  getTotalTracks(): number {
    return this.albums().reduce((sum, album) => sum + (album.track_count || 0), 0);
  }

  getTotalDuration(): number {
    return this.albums().reduce((sum, album) => sum + (album.duration || 0), 0);
  }

  formatTotalDuration(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);

    if (hours > 0) {
      return `${hours} hr ${mins} min`;
    }
    return `${mins} min`;
  }
}
