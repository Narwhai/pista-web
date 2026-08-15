import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';

import { Album } from '../../_shared/models/album';
import { Song } from '../../_shared/models/song';
import { AudioService } from '../../services/audio';
import { formatArtistNames } from '../../services/artist-utils';
import { TracklistComponent } from '../shared/tracklist/tracklist';
import { albumArtworkUrl, ARTWORK_SIZE } from '../../services/artwork-url';

@Component({
  selector: 'app-album-view',
  standalone: true,
  imports: [TracklistComponent, LucideAngularModule],
  templateUrl: './album-view.html',
  styleUrl: './album-view.css',
})
export class AlbumViewComponent {
  private http = inject(HttpClient);
  private router = inject(Router);
  audio = inject(AudioService);

  // Route parameter
  id = input.required<string>();

  // Component state
  album = signal<Album | null>(null);
  loading = signal(true);
  headerImageError = signal(false);
  error = signal<string | null>(null);

  // Expose utility functions to template
  formatArtistNames = formatArtistNames;

  private apiUrl = 'http://localhost:8080/api';

  constructor() {
    // Watch for route param changes and reload album data
    effect(() => {
      const id = this.id();
      if (id) {
        this.loadAlbum();
      }
    });
  }

  async loadAlbum() {
    this.loading.set(true);
    this.error.set(null);

    try {
      const albumId = parseInt(this.id(), 10);
      if (isNaN(albumId)) {
        throw new Error('Invalid album ID');
      }

      const album = await firstValueFrom(
        this.http.get<Album>(`${this.apiUrl}/albums/detail/${albumId}`),
      );
      this.album.set(album);
    } catch (err) {
      console.error('Failed to load album:', err);
      this.error.set('Failed to load album information');
    } finally {
      this.loading.set(false);
    }
  }

  getAlbumArtworkUrl(albumId: number): string {
    return albumArtworkUrl(albumId, ARTWORK_SIZE.HEADER);
  }

  playSong(song: Song): void {
    const album = this.album();
    if (album === null || album.songs.length === 0) {
      return;
    }
    void this.audio.startSource(album.songs, song, {
      sourceKind: 'album',
      sourceId: album.id,
      sourceDisplay: album.name,
    });
  }

  playAlbum(): void {
    const album = this.album();
    const firstSong = album?.songs[0];
    if (album === null || firstSong === undefined) {
      return;
    }
    void this.audio.startSource(album.songs, firstSong, {
      sourceKind: 'album',
      sourceId: album.id,
      sourceDisplay: album.name,
    });
  }

  formatDuration(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  formatTotalDuration(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);

    if (hours > 0) {
      return `${hours} hr ${mins} min`;
    }
    return `${mins} min`;
  }

  navigateToArtist(artistName: string, event?: Event) {
    if (event) {
      event.stopPropagation();
    }
    this.router.navigate(['/artist', artistName]);
  }

  navigateToLabel(labelName: string, event?: Event) {
    if (event) {
      event.stopPropagation();
    }
    this.router.navigate(['/label', labelName]);
  }

  navigateToLanguage(language: string, event?: Event) {
    if (event) {
      event.stopPropagation();
    }
    this.router.navigate(['/language', language]);
  }

  goBack() {
    this.router.navigate(['/']);
  }

  getFileFormat(path: string): string {
    if (!path) return 'Unknown';
    const ext = path.split('.').pop()?.toUpperCase();
    return ext || 'Unknown';
  }

  // Check if any song in the album has producers
  hasProducers(): boolean {
    const album = this.album();
    if (!album || !album.songs) return false;
    return album.songs.some((song) => song.producers && song.producers.length > 0);
  }

  // Check if any song in the album has engineers
  hasEngineers(): boolean {
    const album = this.album();
    if (!album || !album.songs) return false;
    return album.songs.some((song) => song.engineers && song.engineers.length > 0);
  }

  // Check if any song in the album has composers
  hasComposers(): boolean {
    const album = this.album();
    if (!album || !album.songs) return false;
    return album.songs.some((song) => song.composers && song.composers.length > 0);
  }

  // Check if any song in the album has lyricists
  hasLyricists(): boolean {
    const album = this.album();
    if (!album || !album.songs) return false;
    return album.songs.some((song) => song.lyricists && song.lyricists.length > 0);
  }

  // Format artist array as clickable string
  formatArtistsList(artists: Song['primary_artists']): string {
    if (!artists || artists.length === 0) return '';
    return artists.map((a) => a.name).join(', ');
  }

  // Computed labels for pluralization (avoids whitespace issues with inline @if)
  labelsLabel = computed(() => {
    const album = this.album();
    return album && album.labels && album.labels.length > 1 ? 'Labels' : 'Label';
  });

  languagesLabel = computed(() => {
    return this.aggregatedLanguages().length > 1 ? 'Languages' : 'Language';
  });

  countriesLabel = computed(() => {
    return this.aggregatedCountries().length > 1 ? 'Release Countries' : 'Release Country';
  });

  // Aggregate unique non-empty languages across album songs
  aggregatedLanguages = computed(() => {
    const album = this.album();
    if (!album || !album.songs) return [];

    const seen = new Set<string>();
    const result: string[] = [];

    for (const song of album.songs) {
      if (!song.languages) continue;
      for (const lang of song.languages) {
        const lower = lang.toLowerCase();
        if (!seen.has(lower)) {
          seen.add(lower);
          result.push(lang);
        }
      }
    }

    return result;
  });

  // Aggregate unique non-empty release countries across album songs
  aggregatedCountries = computed(() => {
    const album = this.album();
    if (!album || !album.songs) return [];

    const seen = new Set<string>();
    const result: string[] = [];

    for (const song of album.songs) {
      if (!song.release_country) continue;
      const trimmed = song.release_country.trim();
      if (trimmed && !seen.has(trimmed.toLowerCase())) {
        seen.add(trimmed.toLowerCase());
        result.push(trimmed);
      }
    }

    return result;
  });
}
