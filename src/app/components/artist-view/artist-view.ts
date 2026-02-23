import { Component, computed, effect, inject, input, signal, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Router } from '@angular/router';

import { Artist } from '../../_shared/models/artist';
import { Song } from '../../_shared/models/song';
import { Album } from '../../_shared/models/album';
import { AudioService } from '../../services/audio';
import { ViewConfigService } from '../../services/view-config';
import { formatArtistNames } from '../../services/artist-utils';
import { AlbumCardComponent } from '../shared/album-card/album-card';
import { AlbumTracklistComponent } from '../shared/album-tracklist/album-tracklist';

interface ArtistWithAlbums extends Artist {
  albums: Album[];
}

@Component({
  selector: 'app-artist-view',
  standalone: true,
  imports: [AlbumCardComponent, AlbumTracklistComponent],
  templateUrl: './artist-view.html',
  styleUrl: './artist-view.css',
})
export class ArtistViewComponent implements OnInit {
  private http = inject(HttpClient);
  private router = inject(Router);
  audio = inject(AudioService);
  config = inject(ViewConfigService);

  // Route parameter
  name = input.required<string>();

  // Component state
  artist = signal<ArtistWithAlbums | null>(null);
  featuredSongs = signal<Song[]>([]);
  producerSongs = signal<Song[]>([]);
  engineerSongs = signal<Song[]>([]);
  composerSongs = signal<Song[]>([]);
  lyricistSongs = signal<Song[]>([]);
  loading = signal(true);

  totalSongCount = computed(() => {
    const artist = this.artist();
    if (!artist) return 0;
    return (artist.primary_song_count || 0) +
           (artist.featured_song_count || 0) +
           (artist.producer_song_count || 0) +
           (artist.engineer_song_count || 0);
  });
  error = signal<string | null>(null);

  // Group featured songs by album
  featuredSongsByAlbum = computed(() => {
    return this.groupSongsByAlbum(this.featuredSongs());
  });

  // Group producer songs by album
  producerSongsByAlbum = computed(() => {
    return this.groupSongsByAlbum(this.producerSongs());
  });

  // Group engineer songs by album
  engineerSongsByAlbum = computed(() => {
    return this.groupSongsByAlbum(this.engineerSongs());
  });

  // Group composer songs by album
  composerSongsByAlbum = computed(() => {
    return this.groupSongsByAlbum(this.composerSongs());
  });

  // Group lyricist songs by album
  lyricistSongsByAlbum = computed(() => {
    return this.groupSongsByAlbum(this.lyricistSongs());
  });

  private groupSongsByAlbum(songs: Song[]) {
    if (!songs || songs.length === 0) {
      return [];
    }

    // Group by album_id
    const albumMap = new Map<number, Song[]>();
    
    songs.forEach(song => {
      if (!albumMap.has(song.album_id)) {
        albumMap.set(song.album_id, []);
      }
      albumMap.get(song.album_id)!.push(song);
    });

    // Convert to array of album groups
    const albumGroups: Array<{albumId: number; albumName: string; albumYear: number; primaryArtists: string; artists: Artist[]; songs: Song[]}> = [];
    
    albumMap.forEach((songs, albumId) => {
      const firstSong = songs[0];
      // Sort songs by track number
      const sortedSongs = songs.sort((a, b) => a.track_number - b.track_number);
      
      albumGroups.push({
        albumId,
        albumName: firstSong.album,
        albumYear: firstSong.year,
        primaryArtists: formatArtistNames(firstSong.primary_artists),
        artists: firstSong.primary_artists,
        songs: sortedSongs
      });
    });

    // Sort albums by year
    return albumGroups.sort((a, b) => a.albumYear - b.albumYear);
  }

  private apiUrl = 'http://localhost:8080/api';

  // Expose utility functions to template
  formatArtistNames = formatArtistNames;

  constructor() {
    // Watch for route param changes and reload artist data
    effect(() => {
      const name = this.name();
      if (name) {
        this.loadArtist();
      }
    });
  }

  async ngOnInit() {
    // Initial load handled by effect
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

      // Load producer and engineer songs
      await this.loadProducerSongs(artistName);
      await this.loadEngineerSongs(artistName);
      await this.loadComposerSongs(artistName);
      await this.loadLyricistSongs(artistName);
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

  getFeaturedAlbumArtworkUrl(albumId: number): string {
    return `http://localhost:8080/api/album-artwork/${albumId}`;
  }

  goToAlbum(album: Album) {
    // Navigate to album detail view
    if (album.id) {
      this.router.navigate(['/album', album.id]);
    }
  }

  playSong(song: Song, playlist: Song[]) {
    this.audio.playSong(song, playlist);
  }

  playAlbum(songs: Song[]) {
    if (songs.length === 0) return;
    // Sort songs by track number to ensure correct order
    const sortedSongs = [...songs].sort((a, b) => a.track_number - b.track_number);
    this.audio.playSong(sortedSongs[0], sortedSongs);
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

  async loadProducerSongs(artistName: string) {
    try {
      const songs = await firstValueFrom(
        this.http.get<Song[]>(`${this.apiUrl}/artists/${encodeURIComponent(artistName)}/as-producer`)
      );
      this.producerSongs.set(songs || []);
    } catch (err) {
      console.error('Failed to load producer songs:', err);
      this.producerSongs.set([]);
    }
  }

  async loadEngineerSongs(artistName: string) {
    try {
      const songs = await firstValueFrom(
        this.http.get<Song[]>(`${this.apiUrl}/artists/${encodeURIComponent(artistName)}/as-engineer`)
      );
      this.engineerSongs.set(songs || []);
    } catch (err) {
      console.error('Failed to load engineer songs:', err);
      this.engineerSongs.set([]);
    }
  }

  async loadComposerSongs(artistName: string) {
    try {
      const songs = await firstValueFrom(
        this.http.get<Song[]>(`${this.apiUrl}/artists/${encodeURIComponent(artistName)}/as-composer`)
      );
      this.composerSongs.set(songs || []);
    } catch (err) {
      console.error('Failed to load composer songs:', err);
      this.composerSongs.set([]);
    }
  }

  async loadLyricistSongs(artistName: string) {
    try {
      const songs = await firstValueFrom(
        this.http.get<Song[]>(`${this.apiUrl}/artists/${encodeURIComponent(artistName)}/as-lyricist`)
      );
      this.lyricistSongs.set(songs || []);
    } catch (err) {
      console.error('Failed to load lyricist songs:', err);
      this.lyricistSongs.set([]);
    }
  }
}
