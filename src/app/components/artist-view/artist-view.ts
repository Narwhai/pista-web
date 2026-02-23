import { Component, computed, effect, inject, input, signal, OnInit, Signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Router } from '@angular/router';

import { Artist } from '../../_shared/models/artist';
import { Song } from '../../_shared/models/song';
import { Album } from '../../_shared/models/album';
import { AudioService } from '../../services/audio';
import { ViewConfigService, ViewConfig } from '../../services/view-config';
import { formatArtistNames } from '../../services/artist-utils';
import { AlbumCardComponent } from '../shared/album-card/album-card';
import { AlbumTracklistComponent } from '../shared/album-tracklist/album-tracklist';
import { TracklistComponent } from '../shared/tracklist/tracklist';
import { ViewControlsComponent } from '../view-controls/view-controls';

interface ArtistWithAlbums extends Artist {
  albums: Album[];
}

interface SongGroup {
  key: string;
  name: string;
  songs: Song[];
  // Additional props for album-tracklist compatibility
  albumId?: number;
  albumName?: string;
  year?: number;
  artists?: Artist[];
}

// Types for Albums mode grouping
interface AlbumGroupInfo {
  albumId: number;
  albumName: string;
  artists: Artist[];
  year: number;
  songs: Song[];
}

interface AlbumGroupHeader {
  key: string;
  name: string;
  albumGroups: AlbumGroupInfo[];
}

@Component({
  selector: 'app-artist-view',
  standalone: true,
  imports: [AlbumCardComponent, AlbumTracklistComponent, TracklistComponent, ViewControlsComponent],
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

  // View configs for each section
  albumsConfig: Signal<ViewConfig> = this.config.getConfig('artist-albums');
  featuredConfig: Signal<ViewConfig> = this.config.getConfig('artist-featured');
  producerConfig: Signal<ViewConfig> = this.config.getConfig('artist-producer');
  engineerConfig: Signal<ViewConfig> = this.config.getConfig('artist-engineer');
  composerConfig: Signal<ViewConfig> = this.config.getConfig('artist-composer');
  lyricistConfig: Signal<ViewConfig> = this.config.getConfig('artist-lyricist');

  // Helper method to sort songs based on config
  getSortedSongsForSection(songs: Song[], config: ViewConfig): Song[] {
    if (!songs || songs.length === 0) return [];
    
    const sorted = [...songs];
    const { sortBy, sortDirection } = config;
    const multiplier = sortDirection === 'desc' ? -1 : 1;

    return sorted.sort((a, b) => {
      let comparison = 0;
      switch (sortBy) {
        case 'title':
          comparison = (a.title || '').localeCompare(b.title || '');
          break;
        case 'artist':
          const artistA = formatArtistNames(a.primary_artists || []);
          const artistB = formatArtistNames(b.primary_artists || []);
          comparison = artistA.localeCompare(artistB);
          break;
        case 'album':
          comparison = (a.album || '').localeCompare(b.album || '');
          if (comparison === 0) {
            comparison = a.track_number - b.track_number;
          }
          break;
        case 'year':
          comparison = (a.year || 0) - (b.year || 0);
          break;
        case 'duration':
          comparison = (a.duration || 0) - (b.duration || 0);
          break;
        default:
          // Default to album + track number
          comparison = (a.album || '').localeCompare(b.album || '');
          if (comparison === 0) {
            comparison = a.track_number - b.track_number;
          }
      }
      return multiplier * comparison;
    });
  }

  // Album grouping for composer section in Albums mode
  composerAlbumGroups = computed(() => {
    return this.getAlbumGroupsForSection(this.composerSongs(), this.composerConfig());
  });

  // Helper to group albums by criteria for Albums mode
  private getAlbumGroupsForSection(songs: Song[], config: ViewConfig): AlbumGroupHeader[] {
    if (!songs || songs.length === 0) return [];

    const { groupBy, sortBy, sortDirection } = config;
    const multiplier = sortDirection === 'desc' ? -1 : 1;

    // Group songs by album first
    const albumMap = new Map<number, Song[]>();
    songs.forEach(song => {
      if (!albumMap.has(song.album_id)) {
        albumMap.set(song.album_id, []);
      }
      albumMap.get(song.album_id)!.push(song);
    });

    // Create album groups with metadata
    interface AlbumInfo {
      albumId: number;
      albumName: string;
      artists: Artist[];
      year: number;
      genre?: string;
      songs: Song[];
      groupKey: string;
    }

    const albums: AlbumInfo[] = [];
    albumMap.forEach((albumSongs, albumId) => {
      const firstSong = albumSongs[0];
      // Sort songs by track number
      const sortedSongs = [...albumSongs].sort((a, b) => a.track_number - b.track_number);

      let groupKey = 'all';
      switch (groupBy) {
        case 'artist':
          groupKey = formatArtistNames(firstSong.primary_artists || []);
          break;
        case 'year':
          groupKey = (firstSong.year || 0).toString();
          break;
        case 'genre':
          groupKey = firstSong.genre || 'Unknown Genre';
          break;
        case 'release_type':
          groupKey = 'Album'; // Could be enhanced with actual release type data
          break;
        default:
          groupKey = 'All Albums';
      }

      albums.push({
        albumId,
        albumName: firstSong.album || 'Unknown Album',
        artists: firstSong.primary_artists || [],
        year: firstSong.year || 0,
        genre: firstSong.genre,
        songs: sortedSongs,
        groupKey
      });
    });

    // Group albums by the groupKey
    const groupMap = new Map<string, AlbumGroupInfo[]>();
    albums.forEach(album => {
      if (!groupMap.has(album.groupKey)) {
        groupMap.set(album.groupKey, []);
      }
      groupMap.get(album.groupKey)!.push({
        albumId: album.albumId,
        albumName: album.albumName,
        artists: album.artists,
        year: album.year,
        songs: album.songs
      });
    });

    // Convert to final structure
    const result: AlbumGroupHeader[] = [];
    groupMap.forEach((albumGroups, key) => {
      // Sort albums within group
      albumGroups.sort((a, b) => {
        let comparison = 0;
        switch (sortBy) {
          case 'artist':
            const artistA = formatArtistNames(a.artists || []);
            const artistB = formatArtistNames(b.artists || []);
            comparison = artistA.localeCompare(artistB);
            break;
          case 'year':
            comparison = a.year - b.year;
            break;
          case 'track_count':
            comparison = a.songs.length - b.songs.length;
            break;
          case 'duration':
            const durA = a.songs.reduce((sum, s) => sum + (s.duration || 0), 0);
            const durB = b.songs.reduce((sum, s) => sum + (s.duration || 0), 0);
            comparison = durA - durB;
            break;
          default:
            comparison = a.year - b.year;
        }
        return multiplier * comparison;
      });

      // Generate display name
      let displayName = key;
      if (groupBy === 'year') {
        displayName = key === '0' ? 'Unknown Year' : key;
      }

      result.push({
        key,
        name: displayName,
        albumGroups
      });
    });

    // Sort groups
    result.sort((a, b) => {
      if (groupBy === 'year') {
        const yearA = a.key === '0' ? 0 : parseInt(a.key, 10);
        const yearB = b.key === '0' ? 0 : parseInt(b.key, 10);
        return multiplier * (yearA - yearB);
      }
      return multiplier * a.name.localeCompare(b.name);
    });

    return result;
  }

  // Sorted albums based on config
  sortedAlbums = computed(() => {
    const artist = this.artist();
    if (!artist || !artist.albums) return [];
    
    const albums = [...artist.albums];
    const { sortBy, sortDirection } = this.albumsConfig();
    const multiplier = sortDirection === 'desc' ? -1 : 1;
    
    switch (sortBy) {
      case 'year':
        return albums.sort((a, b) => multiplier * ((a.year || 0) - (b.year || 0)));
      case 'artist':
        return albums.sort((a, b) => {
          const artistA = formatArtistNames(a.artists || []);
          const artistB = formatArtistNames(b.artists || []);
          return multiplier * artistA.localeCompare(artistB);
        });
      case 'track_count':
        return albums.sort((a, b) => multiplier * ((a.track_count || 0) - (b.track_count || 0)));
      case 'duration':
        return albums.sort((a, b) => multiplier * ((a.duration || 0) - (b.duration || 0)));
      default:
        return albums.sort((a, b) => {
          const artistA = formatArtistNames(a.artists || []);
          const artistB = formatArtistNames(b.artists || []);
          return multiplier * artistA.localeCompare(artistB);
        });
    }
  });

  // Grouped and sorted song sections - each uses its own config
  featuredSongsGrouped = computed(() => {
    return this.groupAndSortSongs(this.featuredSongs(), this.featuredConfig());
  });

  producerSongsGrouped = computed(() => {
    return this.groupAndSortSongs(this.producerSongs(), this.producerConfig());
  });

  engineerSongsGrouped = computed(() => {
    return this.groupAndSortSongs(this.engineerSongs(), this.engineerConfig());
  });

  composerSongsGrouped = computed(() => {
    return this.groupAndSortSongs(this.composerSongs(), this.composerConfig());
  });

  composerSongsFlat = computed(() => {
    return this.getSortedSongsForSection(this.composerSongs(), this.composerConfig());
  });

  // Flat songs for other sections (for Songs mode)
  featuredSongsFlat = computed(() => {
    return this.getSortedSongsForSection(this.featuredSongs(), this.featuredConfig());
  });

  producerSongsFlat = computed(() => {
    return this.getSortedSongsForSection(this.producerSongs(), this.producerConfig());
  });

  engineerSongsFlat = computed(() => {
    return this.getSortedSongsForSection(this.engineerSongs(), this.engineerConfig());
  });

  lyricistSongsFlat = computed(() => {
    return this.getSortedSongsForSection(this.lyricistSongs(), this.lyricistConfig());
  });

  // Album groups for other sections (for Albums mode)
  featuredAlbumGroups = computed(() => {
    return this.getAlbumGroupsForSection(this.featuredSongs(), this.featuredConfig());
  });

  producerAlbumGroups = computed(() => {
    return this.getAlbumGroupsForSection(this.producerSongs(), this.producerConfig());
  });

  engineerAlbumGroups = computed(() => {
    return this.getAlbumGroupsForSection(this.engineerSongs(), this.engineerConfig());
  });

  lyricistAlbumGroups = computed(() => {
    return this.getAlbumGroupsForSection(this.lyricistSongs(), this.lyricistConfig());
  });

  lyricistSongsGrouped = computed(() => {
    return this.groupAndSortSongs(this.lyricistSongs(), this.lyricistConfig());
  });

  private groupAndSortSongs(songs: Song[], config: ViewConfig): SongGroup[] {
    if (!songs || songs.length === 0) {
      return [];
    }

    const { groupBy, sortBy, sortDirection } = config;
    const multiplier = sortDirection === 'desc' ? -1 : 1;

    // Group songs
    const groups = this.groupSongs(songs, groupBy);

    // Sort groups
    groups.sort((a, b) => {
      let comparison = 0;
      switch (sortBy) {
        case 'year':
          const yearA = a.songs[0]?.year || 0;
          const yearB = b.songs[0]?.year || 0;
          comparison = yearA - yearB;
          break;
        case 'artist':
          const artistA = formatArtistNames(a.songs[0]?.primary_artists || []);
          const artistB = formatArtistNames(b.songs[0]?.primary_artists || []);
          comparison = artistA.localeCompare(artistB);
          break;
        case 'album':
          const albumA = a.songs[0]?.album || '';
          const albumB = b.songs[0]?.album || '';
          comparison = albumA.localeCompare(albumB);
          break;
        case 'title':
          const titleA = a.songs[0]?.title || '';
          const titleB = b.songs[0]?.title || '';
          comparison = titleA.localeCompare(titleB);
          break;
        case 'duration':
          const durA = a.songs.reduce((sum, s) => sum + (s.duration || 0), 0);
          const durB = b.songs.reduce((sum, s) => sum + (s.duration || 0), 0);
          comparison = durA - durB;
          break;
        default:
          comparison = a.name.localeCompare(b.name);
      }
      return multiplier * comparison;
    });

    return groups;
  }

  private groupSongs(songs: Song[], groupBy: string): SongGroup[] {
    // Validate groupBy - default to 'none' if invalid
    const validGroupBy = ['none', 'album', 'artist', 'year', 'duration', 'format', 'producers', 'engineers', 'composers', 'lyricists'].includes(groupBy) 
      ? groupBy 
      : 'none';
    
    if (validGroupBy === 'none') {
      // No grouping - return all songs as a single group
      const sortedSongs = [...songs].sort((a, b) => a.track_number - b.track_number);
      const firstSong = sortedSongs[0];
      return [{
        key: 'all',
        name: 'All Songs',
        songs: sortedSongs,
        albumId: firstSong?.album_id,
        albumName: firstSong?.album,
        year: firstSong?.year,
        artists: firstSong?.primary_artists
      }];
    }

    const groupMap = new Map<string, Song[]>();

    songs.forEach(song => {
      let key: string;

      switch (validGroupBy) {
        case 'album':
          key = `${song.album_id}`;
          break;
        case 'artist':
          key = formatArtistNames(song.primary_artists);
          break;
        case 'year':
          key = `${song.year || 0}`;
          break;
        case 'duration':
          // Group by duration ranges (short < 3min, medium 3-5min, long > 5min)
          const mins = Math.floor((song.duration || 0) / 60);
          if (mins < 3) key = 'short';
          else if (mins < 5) key = 'medium';
          else key = 'long';
          break;
        case 'format':
          const ext = song.path.split('.').pop()?.toUpperCase() || 'Unknown';
          key = ext;
          break;
        case 'producers':
          key = song.producers?.map(p => p.name).join(', ') || 'Unknown';
          break;
        case 'engineers':
          key = song.engineers?.map(e => e.name).join(', ') || 'Unknown';
          break;
        case 'composers':
          key = song.composers?.map(c => c.name).join(', ') || 'Unknown';
          break;
        case 'lyricists':
          key = song.lyricists?.map(l => l.name).join(', ') || 'Unknown';
          break;
        default:
          key = `${song.album_id}`;
      }

      if (!groupMap.has(key)) {
        groupMap.set(key, []);
      }
      groupMap.get(key)!.push(song);
    });

    const groups: SongGroup[] = [];
    groupMap.forEach((groupSongs, key) => {
      // Sort songs within group by album then track number for consistent ordering
      const sortedSongs = [...groupSongs].sort((a, b) => {
        if (a.album_id !== b.album_id) {
          return a.album_id - b.album_id;
        }
        return a.track_number - b.track_number;
      });
      
      // Generate display name for the group
      let name = key;
      const firstSong = sortedSongs[0];
      switch (validGroupBy) {
        case 'album':
          name = firstSong.album || 'Unknown Album';
          break;
        case 'artist':
          name = formatArtistNames(firstSong.primary_artists);
          break;
        case 'year':
          name = key === '0' ? 'Unknown Year' : key;
          break;
        case 'duration':
          const durationNames: Record<string, string> = {
            'short': 'Short (< 3 min)',
            'medium': 'Medium (3-5 min)',
            'long': 'Long (> 5 min)'
          };
          name = durationNames[key] || key;
          break;
      }

      groups.push({
        key,
        name,
        songs: sortedSongs,
        // Additional props for album-tracklist compatibility
        albumId: firstSong.album_id,
        albumName: firstSong.album,
        year: firstSong.year,
        artists: firstSong.primary_artists
      });
    });

    return groups;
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
    console.log('[artist-view] loadLyricistSongs:start', { artistName });
    try {
      const songs = await firstValueFrom(
        this.http.get<Song[]>(`${this.apiUrl}/artists/${encodeURIComponent(artistName)}/as-lyricist`)
      );
      console.log('[artist-view] loadLyricistSongs:success', { count: songs?.length || 0 });
      this.lyricistSongs.set(songs || []);
    } catch (err) {
      console.error('Failed to load lyricist songs:', err);
      this.lyricistSongs.set([]);
    }
  }
}
