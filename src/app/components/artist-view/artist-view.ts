import { Component, inject, input, signal, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Router } from '@angular/router';

import { Artist } from '../../_shared/models/artist';
import { Song } from '../../_shared/models/song';
import { Album } from '../../_shared/models/album';
import { AudioService } from '../../services/audio';
import { formatArtistNames, formatSongTitleWithFeatures } from '../../services/artist-utils';

interface ArtistWithAlbums extends Artist {
  albums: Album[];
}

@Component({
  selector: 'app-artist-view',
  standalone: true,
  imports: [],
  templateUrl: './artist-view.html',
  styleUrl: './artist-view.css',
})
export class ArtistViewComponent implements OnInit {
  private http = inject(HttpClient);
  private router = inject(Router);
  audio = inject(AudioService);

  // Route parameter
  name = input.required<string>();

  // Component state
  artist = signal<ArtistWithAlbums | null>(null);
  featuredSongs = signal<Song[]>([]);
  loading = signal(true);
  error = signal<string | null>(null);

  private apiUrl = 'http://localhost:8080/api';

  // Expose utility functions to template
  formatArtistNames = formatArtistNames;
  formatSongTitleWithFeatures = formatSongTitleWithFeatures;

  async ngOnInit() {
    await this.loadArtist();
  }

  async loadArtist() {
    this.loading.set(true);
    this.error.set(null);

    try {
      const artistName = decodeURIComponent(this.name());

      // Fetch artist with albums
      const artist = await firstValueFrom(
        this.http.get<ArtistWithAlbums>(`${this.apiUrl}/artists/${encodeURIComponent(artistName)}`)
      );
      this.artist.set(artist);

      // Fetch featured songs
      const featured = await firstValueFrom(
        this.http.get<Song[]>(
          `${this.apiUrl}/artists/${encodeURIComponent(artistName)}/featured-songs`
        )
      );
      this.featuredSongs.set(featured || []);
    } catch (err) {
      console.error('Failed to load artist:', err);
      this.error.set('Failed to load artist information');
    } finally {
      this.loading.set(false);
    }
  }

  getAlbumArtworkUrl(album: Album): string {
    return `http://localhost:8080/api/album-artwork/${album.id}`;
  }

  goToAlbum(album: Album) {
    // Navigate to album detail view
    // For now, we'll just play the first song
    if (album.songs && album.songs.length > 0) {
      this.audio.playSong(album.songs[0], album.songs);
    }
  }

  playSong(song: Song, playlist: Song[]) {
    this.audio.playSong(song, playlist);
  }

  formatDuration(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  navigateToArtist(artistName: string) {
    this.router.navigate(['/artist', artistName]);
  }

  goBack() {
    this.router.navigate(['/']);
  }
}
