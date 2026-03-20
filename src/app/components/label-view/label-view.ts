import { Component, computed, effect, inject, input, signal, Signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';

import { Album } from '../../_shared/models/album';
import { ViewConfigService, ViewConfig } from '../../services/view-config';
import { formatArtistNames } from '../../services/artist-utils';
import { ViewControlsComponent } from '../view-controls/view-controls';
import { albumArtworkUrl, ARTWORK_SIZE } from '../../services/artwork-url';

@Component({
  selector: 'app-label-view',
  standalone: true,
  imports: [ViewControlsComponent, LucideAngularModule],
  templateUrl: './label-view.html',
  styleUrl: './label-view.css',
})
export class LabelViewComponent {
  private http = inject(HttpClient);
  private router = inject(Router);
  private configService = inject(ViewConfigService);

  // Route parameter
  name = input.required<string>();

  // Component state
  label = signal<string>('');
  albums = signal<Album[]>([]);
  loading = signal(true);
  error = signal<string | null>(null);
  failedArtwork = signal<Set<number>>(new Set());

  // View config for this view
  albumsConfig: Signal<ViewConfig> = this.configService.getConfig('label-albums');

  // Sorted albums based on config
  sortedAlbums = computed(() => {
    const albums = this.albums();
    if (!albums || albums.length === 0) return [];

    const sorted = [...albums];
    const { sortBy, sortDirection } = this.albumsConfig();
    const multiplier = sortDirection === 'desc' ? -1 : 1;

    switch (sortBy) {
      case 'year':
        return sorted.sort((a, b) => multiplier * ((a.year || 0) - (b.year || 0)));
      case 'artist':
        return sorted.sort((a, b) => {
          const artistA = formatArtistNames(a.artists || []);
          const artistB = formatArtistNames(b.artists || []);
          return multiplier * artistA.localeCompare(artistB);
        });
      case 'track_count':
        return sorted.sort((a, b) => multiplier * ((a.track_count || 0) - (b.track_count || 0)));
      case 'duration':
        return sorted.sort((a, b) => multiplier * ((a.duration || 0) - (b.duration || 0)));
      default:
        return sorted.sort((a, b) => {
          const artistA = formatArtistNames(a.artists || []);
          const artistB = formatArtistNames(b.artists || []);
          return multiplier * artistA.localeCompare(artistB);
        });
    }
  });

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
        this.http.get<Album[]>(`${this.apiUrl}/labels/${encodeURIComponent(labelName)}/albums`),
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
    return albumArtworkUrl(albumId, ARTWORK_SIZE.CARD);
  }

  onArtworkError(albumId: number): void {
    this.failedArtwork.update(set => {
      const next = new Set(set);
      next.add(albumId);
      return next;
    });
  }

  hasArtworkFailed(albumId: number): boolean {
    return this.failedArtwork().has(albumId);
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
