import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';

import { LibraryService } from '../../../services/library';
import { ViewConfigService, GroupSortBy } from '../../../services/view-config';
import { AudioService } from '../../../services/audio';
import {
  formatArtistNames,
  getArtistSortKey,
  getCollaborationKey,
} from '../../../services/artist-utils';
import { Album } from '../../../_shared/models/album';
import { Song } from '../../../_shared/models/song';
import { SongTitleComponent } from '../../shared/song-title/song-title';
import { albumArtworkUrl, ARTWORK_SIZE } from '../../../services/artwork-url';
import { AlbumTracklistComponent } from '../../shared/album-tracklist/album-tracklist';

interface ArtistGroup {
  name: string;
  albums: Album[];
  sortKey: string;
  collaborationKey: string; // Unique key for artist combination
}

interface SongGroup {
  name: string;
  songs: Song[];
  sortKey: string;
}

@Component({
  selector: 'app-data-table',
  standalone: true,
  imports: [SongTitleComponent, AlbumTracklistComponent, LucideAngularModule],
  templateUrl: './data-table.html',
  styleUrl: './data-table.css',
})
export class DataTableComponent {
  library = inject(LibraryService);
  config = inject(ViewConfigService);
  audio = inject(AudioService);
  router = inject(Router);

  // Expose utility functions to template
  formatArtistNames = formatArtistNames;

  hasProducers(): boolean {
    const songs = this.library.songs();
    return songs.some((song) => song.producers && song.producers.length > 0);
  }

  hasEngineers(): boolean {
    const songs = this.library.songs();
    return songs.some((song) => song.engineers && song.engineers.length > 0);
  }

  navigateToArtist(artistName: string, event?: Event) {
    if (event) {
      event.stopPropagation();
    }
    this.router.navigate(['/artist', encodeURIComponent(artistName)]);
  }

  navigateToAlbum(albumID: number | undefined, event?: Event) {
    if (!albumID) return;
    if (event) {
      event.stopPropagation();
    }
    this.router.navigate(['/album', encodeURIComponent(albumID)]);
  }

  // Hierarchical grouping: Artist -> Album -> Songs
  artistGroups = computed(() => {
    const songs = this.library.songs();
    const groupBy = this.config.groupBy();

    if (this.config.viewMode() !== 'album' || groupBy === 'none') {
      return []; // Handled by sortedSongs computed
    }

    // Group by Album Artist -> Album
    if (groupBy === 'album_artist') {
      // Group songs by collaboration key (artist combination)
      const artistCollabMap = new Map<string, Map<string, Song[]>>();

      songs.forEach((song) => {
        // Use collaboration key to group same artist combinations together
        const collabKey = getCollaborationKey(song.primary_artists);
        const albumName = song.album || 'Unknown Album';

        if (!artistCollabMap.has(collabKey)) {
          artistCollabMap.set(collabKey, new Map());
        }

        const albumMap = artistCollabMap.get(collabKey)!;
        if (!albumMap.has(albumName)) {
          albumMap.set(albumName, []);
        }

        albumMap.get(albumName)!.push(song);
      });

      // Convert to structured format
      const artistGroups: ArtistGroup[] = [];

      artistCollabMap.forEach((albumMap, collabKey) => {
        const albums: Album[] = [];

        albumMap.forEach((songs, albumName) => {
          // Sort songs by track number
          const sortedSongs = songs.sort((a, b) => a.track_number - b.track_number);
          const firstSong = sortedSongs[0];

          albums.push({
            id: firstSong.album_id,
            name: albumName,
            artists: firstSong.primary_artists,
            year: firstSong.year || 0,
            genre: firstSong.genre,
            songs: sortedSongs,
          });
        });

        // Sort albums by year
        albums.sort((a, b) => a.year - b.year);

        // Get display name and sort key from first song's artists
        const firstSong = albums[0]?.songs[0];
        const artistDisplayName = formatArtistNames(firstSong?.primary_artists || []);
        const artistSort = getArtistSortKey(firstSong?.primary_artists || []);

        artistGroups.push({
          name: artistDisplayName,
          albums: albums,
          sortKey: artistSort,
          collaborationKey: collabKey,
        });
      });

      // Sort artist groups based on groupSortBy configuration
      const groupSortBy = this.config.groupSortBy();
      const groupSortDirection = this.config.groupSortDirection();
      const directionMultiplier = groupSortDirection === 'desc' ? -1 : 1;
      artistGroups.sort((a, b) => {
        const valueA = this.getGroupSortValue(a, groupSortBy);
        const valueB = this.getGroupSortValue(b, groupSortBy);

        if (typeof valueA === 'string' && typeof valueB === 'string') {
          return valueA.localeCompare(valueB) * directionMultiplier;
        }
        // For numeric values (year, track_count)
        return ((valueA as number) - (valueB as number)) * directionMultiplier;
      });

      return artistGroups;
    } else if (groupBy === 'album') {
      // Group by Album (flat list of albums)
      // Use collaboration key + album name for uniqueness
      const albumMap = new Map<string, Song[]>();

      songs.forEach((song) => {
        const albumName = song.album || 'Unknown Album';
        const collabKey = getCollaborationKey(song.primary_artists);
        const key = `${albumName}|${collabKey}`;

        if (!albumMap.has(key)) {
          albumMap.set(key, []);
        }
        albumMap.get(key)!.push(song);
      });

      const albums: Album[] = [];

      albumMap.forEach((songs) => {
        const sortedSongs = songs.sort((a, b) => a.track_number - b.track_number);
        const firstSong = sortedSongs[0];

        albums.push({
          id: firstSong.album_id,
          name: firstSong.album || 'Unknown Album',
          artists: firstSong.primary_artists,
          year: firstSong.year || 0,
          genre: firstSong.genre,
          songs: sortedSongs,
        });
      });

      // Sort albums by name
      albums.sort((a, b) => a.name.localeCompare(b.name));

      // Return single group containing all albums
      return [
        {
          name: 'All Albums',
          albums: albums,
          sortKey: 'All Albums',
          collaborationKey: 'all',
        },
      ];
    } else if (groupBy === 'year') {
      // Group by Year
      const yearMap = new Map<number, Map<string, Song[]>>();

      songs.forEach((song) => {
        const year = song.year || 0;
        const albumName = song.album || 'Unknown Album';
        const collabKey = getCollaborationKey(song.primary_artists);
        const key = `${albumName}|${collabKey}`;

        if (!yearMap.has(year)) {
          yearMap.set(year, new Map());
        }
        const albumMap = yearMap.get(year)!;

        if (!albumMap.has(key)) {
          albumMap.set(key, []);
        }
        albumMap.get(key)!.push(song);
      });

      const yearGroups: ArtistGroup[] = [];

      yearMap.forEach((albumMap, year) => {
        const albums: Album[] = [];

        albumMap.forEach((songs) => {
          const sortedSongs = songs.sort((a, b) => a.track_number - b.track_number);
          const firstSong = sortedSongs[0];

          albums.push({
            id: firstSong.album_id,
            name: firstSong.album || 'Unknown Album',
            artists: firstSong.primary_artists,
            year: firstSong.year || 0,
            genre: firstSong.genre,
            songs: sortedSongs,
          });
        });

        // Sort albums within year by Artist then Name
        albums.sort((a, b) => {
          const artistCompare = formatArtistNames(a.artists).localeCompare(
            formatArtistNames(b.artists),
          );
          if (artistCompare !== 0) return artistCompare;
          return a.name.localeCompare(b.name);
        });

        yearGroups.push({
          name: year === 0 ? 'Unknown Year' : year.toString(),
          albums: albums,
          sortKey: year.toString(),
          collaborationKey: year.toString(),
        });
      });

      // Sort years based on group sort direction
      const groupSortDirection = this.config.groupSortDirection();
      const directionMultiplier = groupSortDirection === 'desc' ? -1 : 1;
      yearGroups.sort((a, b) => {
        if (a.name === 'Unknown Year') return 1; // Put unknown at the end
        if (b.name === 'Unknown Year') return -1;
        return (Number(a.name) - Number(b.name)) * directionMultiplier;
      });

      return yearGroups;
    }

    return [];
  });

  // Flat sorted list for table view (when groupBy is 'none')
  sortedSongs = computed(() => {
    if (this.config.viewMode() !== 'table' || this.config.groupBy() !== 'none') {
      return [];
    }
    return this.getSortedSongs(this.library.songs());
  });

  // Grouped songs for table view
  tableGroups = computed(() => {
    const songs = this.library.songs();
    const groupBy = this.config.groupBy();

    if (this.config.viewMode() !== 'table' || groupBy === 'none') {
      return [];
    }

    const groupsMap = new Map<string, Song[]>();

    if (groupBy === 'album_artist') {
      songs.forEach((song) => {
        const key = getCollaborationKey(song.primary_artists);
        if (!groupsMap.has(key)) {
          groupsMap.set(key, []);
        }
        groupsMap.get(key)!.push(song);
      });
    } else if (groupBy === 'album') {
      songs.forEach((song) => {
        const albumName = song.album || 'Unknown Album';
        const collabKey = getCollaborationKey(song.primary_artists);
        const key = `${albumName}|${collabKey}`;
        if (!groupsMap.has(key)) {
          groupsMap.set(key, []);
        }
        groupsMap.get(key)!.push(song);
      });
    } else if (groupBy === 'year') {
      songs.forEach((song) => {
        const key = (song.year || 0).toString();
        if (!groupsMap.has(key)) {
          groupsMap.set(key, []);
        }
        groupsMap.get(key)!.push(song);
      });
    }

    const songGroups: SongGroup[] = [];
    const groupSortBy = this.config.groupSortBy();
    const groupSortDirection = this.config.groupSortDirection();
    const directionMultiplier = groupSortDirection === 'desc' ? -1 : 1;

    groupsMap.forEach((groupSongs, key) => {
      const sortedSongs = this.getSortedSongs(groupSongs);
      let name = key;
      let sortKey = key;

      if (groupBy === 'album_artist') {
        const firstSong = sortedSongs[0];
        name = formatArtistNames(firstSong?.primary_artists || []);
        sortKey = getArtistSortKey(firstSong?.primary_artists || []);
      } else if (groupBy === 'album') {
        const parts = key.split('|');
        name = parts[0] || 'Unknown Album';
        sortKey = name;
      } else if (groupBy === 'year') {
        name = key === '0' ? 'Unknown Year' : key;
        sortKey = name;
      }

      songGroups.push({
        name,
        songs: sortedSongs,
        sortKey,
      });
    });

    // Sort groups based on groupSortBy configuration
    songGroups.sort((a, b) => {
      const valueA = this.getSongGroupSortValue(a, groupSortBy, groupBy);
      const valueB = this.getSongGroupSortValue(b, groupSortBy, groupBy);

      if (typeof valueA === 'string' && typeof valueB === 'string') {
        return valueA.localeCompare(valueB) * directionMultiplier;
      }
      return ((valueA as number) - (valueB as number)) * directionMultiplier;
    });

    return songGroups;
  });

  private getSongGroupSortValue(
    group: SongGroup,
    groupSortBy: GroupSortBy,
    groupBy: string,
  ): string | number {
    switch (groupSortBy) {
      case 'name':
        return group.sortKey;
      case 'year':
        if (groupBy === 'year') {
          return group.name === 'Unknown Year' ? 0 : parseInt(group.name, 10);
        }
        return 0;
      case 'track_count':
        return group.songs.length;
      default:
        return group.sortKey;
    }
  }

  private getSortedSongs(songs: Song[]): Song[] {
    const sorted = [...songs];
    const sortBy = this.config.sortBy();

    return sorted.sort((a, b) => {
      let comparison = 0;

      if (sortBy === 'album_artist') {
        // Sort by: primary artists → album → track_number
        const artistA = formatArtistNames(a.primary_artists);
        const artistB = formatArtistNames(b.primary_artists);
        comparison = artistA.localeCompare(artistB);

        if (comparison === 0) {
          // Same artist, sort by album
          const albumA = a.album || '';
          const albumB = b.album || '';
          comparison = albumA.localeCompare(albumB);

          if (comparison === 0) {
            // Same album, sort by track number
            return a.track_number - b.track_number;
          }
        }
      } else if (sortBy === 'album') {
        // Sort by: album → track_number
        const albumA = a.album || '';
        const albumB = b.album || '';
        comparison = albumA.localeCompare(albumB);

        if (comparison === 0) {
          return a.track_number - b.track_number;
        }
      } else if (sortBy === 'year') {
        // Sort by: year → artist → album → track_number
        comparison = a.year - b.year;

        if (comparison === 0) {
          const artistA = formatArtistNames(a.primary_artists);
          const artistB = formatArtistNames(b.primary_artists);
          comparison = artistA.localeCompare(artistB);

          if (comparison === 0) {
            const albumA = a.album || '';
            const albumB = b.album || '';
            comparison = albumA.localeCompare(albumB);

            if (comparison === 0) {
              return a.track_number - b.track_number;
            }
          }
        }
      } else if (sortBy === 'title') {
        // Sort by: title only
        const titleA = a.title || '';
        const titleB = b.title || '';
        comparison = titleA.localeCompare(titleB);
      }

      return comparison;
    });
  }

  playSong(song: Song): void {
    let songs: Song[];

    if (this.config.viewMode() === 'table') {
      songs = this.config.groupBy() === 'none'
        ? this.sortedSongs()
        : this.tableGroups().flatMap((group) => group.songs);
    } else {
      songs = this.artistGroups().flatMap((group) =>
        group.albums.flatMap((album) => album.songs),
      );
    }

    void this.audio.startSource(songs, song, {
      sourceKind: 'library',
      sourceDisplay: 'Library',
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

  getAlbumArtworkUrl(albumId: number): string {
    return albumArtworkUrl(albumId, ARTWORK_SIZE.CARD);
  }

  getSongAlbumArtworkUrl(song: Song): string {
    return albumArtworkUrl(song.album_id, ARTWORK_SIZE.CARD);
  }

  failedArtwork = signal<Set<number>>(new Set());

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

  formatDuration(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  // Dynamic Background Logic (commented out ColorThief feature)
  albumStyles = new Map<string, { [key: string]: string }>();

  getAlbumStyle(album: Album): { [key: string]: string } {
    const key = `${formatArtistNames(album.artists)}|${album.name}`;
    return this.albumStyles.get(key) || {};
  }

  getFileFormat(path: string): string {
    if (!path) return 'Unknown';
    const ext = path.split('.').pop()?.toUpperCase();
    return ext || 'Unknown';
  }

  // Helper function to get sort value based on groupSortBy configuration
  private getGroupSortValue(group: ArtistGroup, groupSortBy: GroupSortBy): string | number {
    switch (groupSortBy) {
      case 'name':
        return group.sortKey;
      case 'year':
        // Return the year of the first album, or 0 if no albums
        return group.albums[0]?.year || 0;
      case 'track_count':
        // Sum up all songs across all albums in the group
        return group.albums.reduce((total, album) => total + album.songs.length, 0);
      default:
        return group.sortKey;
    }
  }
}
