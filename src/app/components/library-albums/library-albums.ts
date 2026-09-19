import { Component, computed, effect, inject, ChangeDetectionStrategy } from '@angular/core';

import { LibraryService } from '../../services/library';
import { ViewConfigService, ViewConfig } from '../../services/view-config';
import { AudioService } from '../../services/audio';
import { compareDurations, sumSongDurations } from '../../services/time-utils';
import { Album } from '../../_shared/models/album';
import { Song } from '../../_shared/models/song';
import { formatArtistNames, getArtistSortKey } from '../../services/artist-utils';
import { AlbumCardComponent } from '../shared/album-card/album-card';
import { AlbumTracklistComponent } from '../shared/album-tracklist/album-tracklist';
import { LibrarySearchComponent } from '../shared/library-search/library-search';
import { ViewControlsComponent } from '../view-controls/view-controls';

interface AlbumGroup {
  key: string;
  name: string;
  albums: Album[];
}

@Component({
  selector: 'app-library-albums',
  standalone: true,
  imports: [
    AlbumCardComponent,
    AlbumTracklistComponent,
    LibrarySearchComponent,
    ViewControlsComponent,
  ],
  templateUrl: './library-albums.html',
  changeDetection: ChangeDetectionStrategy.Eager,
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

  playSong(song: Song, songs: Song[]): void {
    void this.audio.startSource(songs, song, {
      sourceKind: 'album',
      sourceId: song.album_id,
      sourceDisplay: song.album,
    });
  }

  playAlbum(songs: Song[]): void {
    const sortedSongs = [...songs].sort((left, right) => left.track_number - right.track_number);
    const firstSong = sortedSongs[0];
    if (firstSong === undefined) {
      return;
    }
    void this.audio.startSource(sortedSongs, firstSong, {
      sourceKind: 'album',
      sourceId: firstSong.album_id,
      sourceDisplay: firstSong.album,
    });
  }
  private buildAlbums(songs: Song[]): Album[] {
    if (!songs || songs.length === 0) return [];

    const albumMap = new Map<number, Album>();

    songs.forEach((song) => {
      let album = albumMap.get(song.album_id);

      if (!album) {
        album = {
          id: song.album_id,
          name: song.album || 'Unknown Album',
          artists: song.primary_artists || [],
          year: song.year || 0,
          genre: song.genre,
          release_type: song.release_type,
          track_count: 0,
          duration: 0,
          songs: [],
        };
        albumMap.set(song.album_id, album);
      }

      album.songs.push(song);
    });

    const albums = Array.from(albumMap.values());

    albums.forEach((album) => {
      album.songs.sort((a, b) => a.track_number - b.track_number);
      album.track_count = album.songs.length;
      album.duration = sumSongDurations(album.songs);
    });

    return albums;
  }

  private groupAlbums(albums: Album[], config: ViewConfig): AlbumGroup[] {
    if (!albums || albums.length === 0) return [];

    const { groupBy, sortBy, sortDirection, groupSortDirection } = config;
    const groupMultiplier = groupSortDirection === 'desc' ? -1 : 1;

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

    const groups = Array.from(groupsMap, ([key, groupAlbums]) => {
      const sortedAlbums = this.sortAlbums(groupAlbums, sortBy, sortDirection);
      let name = key;
      if (groupBy === 'year') {
        name = key === '0' ? 'Unknown Year' : key;
      }

      return {
        key,
        name,
        albums: sortedAlbums,
      };
    });

    groups.sort((a, b) => {
      if (groupBy === 'year') {
        const yearA = a.key === '0' ? 0 : parseInt(a.key, 10);
        const yearB = b.key === '0' ? 0 : parseInt(b.key, 10);
        return groupMultiplier * (yearA - yearB);
      }
      return groupMultiplier * a.name.localeCompare(b.name);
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
          return (
            compareDurations(a.duration, b.duration, sortDirection) ||
            multiplier * a.name.localeCompare(b.name)
          );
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
