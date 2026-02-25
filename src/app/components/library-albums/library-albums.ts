import { Component, computed, effect, inject } from '@angular/core';

import { LibraryService } from '../../services/library';
import { ViewConfigService, ViewConfig } from '../../services/view-config';
import { AudioService } from '../../services/audio';
import { Album } from '../../_shared/models/album';
import { Song } from '../../_shared/models/song';
import { formatArtistNames, getArtistSortKey } from '../../services/artist-utils';
import { AlbumCardComponent } from '../shared/album-card/album-card';
import { AlbumTracklistComponent } from '../shared/album-tracklist/album-tracklist';
import { ViewControlsComponent } from '../view-controls/view-controls';

interface AlbumGroup {
  key: string;
  name: string;
  albums: Album[];
}

@Component({
  selector: 'app-library-albums',
  standalone: true,
  imports: [AlbumCardComponent, AlbumTracklistComponent, ViewControlsComponent],
  templateUrl: './library-albums.html',
  styleUrl: './library-albums.css',
})
export class LibraryAlbumsComponent {
  private library = inject(LibraryService);
  private configService = inject(ViewConfigService);
  private audio = inject(AudioService);

  albumConfig = computed(() => this.configService.getConfig('library-albums')());

  constructor() {
    effect(() => {
      const config = this.configService.getConfig('library-albums')();

      if (config.level !== 'album') {
        this.configService.setLevel('library-albums', 'album');
      }

      if (config.layout !== 'grid' && config.layout !== 'list') {
        this.configService.setLayout('library-albums', 'grid');
      }
    });
  }

  albums = computed(() => this.buildAlbums(this.library.songs()));

  albumGroups = computed(() => this.groupAlbums(this.albums(), this.albumConfig()));

  formatArtistNames = formatArtistNames;

  playSong(song: Song, playlist: Song[]): void {
    this.audio.playSong(song, playlist);
  }

  playAlbum(songs: Song[]): void {
    if (!songs || songs.length === 0) return;
    const sortedSongs = [...songs].sort((a, b) => a.track_number - b.track_number);
    this.audio.playSong(sortedSongs[0], sortedSongs);
  }

  private buildAlbums(songs: Song[]): Album[] {
    if (!songs || songs.length === 0) return [];

    const albumMap = new Map<number, Song[]>();

    songs.forEach((song) => {
      if (!albumMap.has(song.album_id)) {
        albumMap.set(song.album_id, []);
      }
      albumMap.get(song.album_id)!.push(song);
    });

    const albums: Album[] = [];

    albumMap.forEach((albumSongs, albumId) => {
      const sortedSongs = [...albumSongs].sort((a, b) => a.track_number - b.track_number);
      const firstSong = sortedSongs[0];
      const duration = sortedSongs.reduce((total, current) => total + (current.duration || 0), 0);

      albums.push({
        id: albumId,
        name: firstSong.album || 'Unknown Album',
        artists: firstSong.primary_artists || [],
        year: firstSong.year || 0,
        genre: firstSong.genre,
        release_type: firstSong.release_type,
        track_count: sortedSongs.length,
        duration,
        songs: sortedSongs,
      });
    });

    return albums;
  }

  private groupAlbums(albums: Album[], config: ViewConfig): AlbumGroup[] {
    if (!albums || albums.length === 0) return [];

    const { groupBy, sortBy, sortDirection } = config;
    const multiplier = sortDirection === 'desc' ? -1 : 1;

    const groupsMap = new Map<string, Album[]>();

    albums.forEach((album) => {
      let key = 'all';
      switch (groupBy) {
        case 'artist':
          key = formatArtistNames(album.artists || []);
          break;
        case 'year':
          key = `${album.year || 0}`;
          break;
        case 'genre':
          key = album.genre || 'Unknown Genre';
          break;
        case 'release_type':
          key = album.release_type || 'Unknown Release';
          break;
        case 'none':
        default:
          key = 'all';
      }

      if (!groupsMap.has(key)) {
        groupsMap.set(key, []);
      }
      groupsMap.get(key)!.push(album);
    });

    const groups: AlbumGroup[] = [];

    groupsMap.forEach((groupAlbums, key) => {
      const sortedAlbums = this.sortAlbums(groupAlbums, sortBy, sortDirection);
      let name = key;
      if (groupBy === 'year') {
        name = key === '0' ? 'Unknown Year' : key;
      }

      groups.push({
        key,
        name,
        albums: sortedAlbums,
      });
    });

    groups.sort((a, b) => {
      if (groupBy === 'year') {
        const yearA = a.key === '0' ? 0 : parseInt(a.key, 10);
        const yearB = b.key === '0' ? 0 : parseInt(b.key, 10);
        return multiplier * (yearA - yearB);
      }
      return multiplier * a.name.localeCompare(b.name);
    });

    return groups;
  }

  private sortAlbums(albums: Album[], sortBy: string, sortDirection: 'asc' | 'desc'): Album[] {
    const multiplier = sortDirection === 'desc' ? -1 : 1;
    const sorted = [...albums];

    sorted.sort((a, b) => {
      let comparison = 0;
      switch (sortBy) {
        case 'artist':
          comparison = getArtistSortKey(a.artists || []).localeCompare(
            getArtistSortKey(b.artists || []),
          );
          break;
        case 'year':
          comparison = (a.year || 0) - (b.year || 0);
          break;
        case 'track_count':
          comparison = (a.track_count || a.songs.length) - (b.track_count || b.songs.length);
          break;
        case 'duration':
          comparison = (a.duration || 0) - (b.duration || 0);
          break;
        default:
          comparison = getArtistSortKey(a.artists || []).localeCompare(
            getArtistSortKey(b.artists || []),
          );
      }

      if (comparison === 0) {
        comparison = (a.name || '').localeCompare(b.name || '');
      }

      return multiplier * comparison;
    });

    return sorted;
  }
}
