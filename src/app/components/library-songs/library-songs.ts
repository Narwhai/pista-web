import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';

import { LibraryService } from '../../services/library';
import { ViewConfigService, ViewConfig } from '../../services/view-config';
import { AudioService } from '../../services/audio';
import { Song } from '../../_shared/models/song';
import { TracklistComponent, TracklistColumn } from '../shared/tracklist/tracklist';
import { ViewControlsComponent } from '../view-controls/view-controls';
import { formatArtistNames } from '../../services/artist-utils';

interface SongGroup {
  key: string;
  name: string;
  songs: Song[];
}

@Component({
  selector: 'app-library-songs',
  standalone: true,
  imports: [TracklistComponent, ViewControlsComponent],
  templateUrl: './library-songs.html',
  styleUrl: './library-songs.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LibrarySongsComponent {
  private library = inject(LibraryService);
  private configService = inject(ViewConfigService);
  private audio = inject(AudioService);

  songsConfig = computed(() => this.configService.getConfig('library-songs')());

  constructor() {
    effect(() => {
      const config = this.configService.getConfig('library-songs')();
      const needsLevel = config.level !== 'song';
      const needsColumns = !config.columns || config.columns.length === 0;

      if (needsLevel || needsColumns) {
        // Batch both updates into a single setConfig to avoid cascading re-renders
        this.configService.setConfig('library-songs', {
          ...(needsLevel ? { level: 'song' as const } : {}),
          ...(needsColumns ? { columns: this.defaultColumns } : {}),
        });
      }
    });
  }

  defaultColumns: TracklistColumn[] = [
    'cover',
    'album',
    'duration',
    'format',
    'producers',
    'engineers',
    'composers',
    'lyricists',
  ];

  availableColumns: TracklistColumn[] = [
    'cover',
    'album',
    'duration',
    'format',
    'producers',
    'engineers',
    'composers',
    'lyricists',
    'languages',
    'release_country',
  ];

  columnSelection = computed(() => {
    const config = this.songsConfig();
    return (config.columns as TracklistColumn[] | undefined) ?? this.defaultColumns;
  });

  songGroups = computed(() => this.groupAndSortSongs(this.library.songs(), this.songsConfig()));

  playSong(song: Song, playlist: Song[]): void {
    this.audio.playSong(song, playlist);
  }

  onColumnsChange(columns: TracklistColumn[]): void {
    this.configService.setColumns('library-songs', columns);
  }

  private groupAndSortSongs(songs: Song[], config: ViewConfig): SongGroup[] {
    if (!songs || songs.length === 0) {
      return [];
    }

    const { groupBy, sortBy, sortDirection, groupSortDirection } = config;
    const groupMultiplier = groupSortDirection === 'desc' ? -1 : 1;

    const groups = this.groupSongs(songs, groupBy, sortBy, sortDirection);

    groups.sort((a, b) => {
      let comparison = 0;
      switch (sortBy) {
        case 'year':
          comparison = (a.songs[0]?.year || 0) - (b.songs[0]?.year || 0);
          break;
        case 'artist':
          comparison = formatArtistNames(a.songs[0]?.primary_artists || []).localeCompare(
            formatArtistNames(b.songs[0]?.primary_artists || []),
          );
          break;
        case 'album':
          comparison = (a.songs[0]?.album || '').localeCompare(b.songs[0]?.album || '');
          break;
        case 'title':
          comparison = (a.songs[0]?.title || '').localeCompare(b.songs[0]?.title || '');
          break;
        case 'duration':
          comparison =
            a.songs.reduce((sum, s) => sum + (s.duration || 0), 0) -
            b.songs.reduce((sum, s) => sum + (s.duration || 0), 0);
          break;
        default:
          comparison = a.name.localeCompare(b.name);
      }
      return groupMultiplier * comparison;
    });

    return groups;
  }

  private groupSongs(
    songs: Song[],
    groupBy: string,
    sortBy: string,
    sortDirection: 'asc' | 'desc',
  ): SongGroup[] {
    const validGroupBy = [
      'none',
      'album',
      'artist',
      'year',
      'duration',
      'format',
      'producers',
      'engineers',
      'composers',
      'lyricists',
    ].includes(groupBy)
      ? groupBy
      : 'none';

    const groups: SongGroup[] = [];

    if (validGroupBy === 'none') {
      const sortedSongs = this.sortSongs([...songs], sortBy, sortDirection);
      groups.push({ key: 'all', name: 'All Songs', songs: sortedSongs });
      return groups;
    }

    const groupMap = new Map<string, Song[]>();

    songs.forEach((song) => {
      let key: string;
      switch (validGroupBy) {
        case 'album':
          key = `${song.album_id}`;
          break;
        case 'artist':
          key = formatArtistNames(song.primary_artists || []);
          break;
        case 'year':
          key = `${song.year || 0}`;
          break;
        case 'duration':
          const mins = Math.floor((song.duration || 0) / 60);
          if (mins < 3) key = 'short';
          else if (mins < 5) key = 'medium';
          else key = 'long';
          break;
        case 'format':
          key = song.path.split('.').pop()?.toUpperCase() || 'Unknown';
          break;
        case 'producers':
          key = song.producers?.map((p) => p.name).join(', ') || 'Unknown';
          break;
        case 'engineers':
          key = song.engineers?.map((e) => e.name).join(', ') || 'Unknown';
          break;
        case 'composers':
          key = song.composers?.map((c) => c.name).join(', ') || 'Unknown';
          break;
        case 'lyricists':
          key = song.lyricists?.map((l) => l.name).join(', ') || 'Unknown';
          break;
        default:
          key = `${song.album_id}`;
      }

      if (!groupMap.has(key)) {
        groupMap.set(key, []);
      }
      groupMap.get(key)!.push(song);
    });

    groupMap.forEach((groupSongs, key) => {
      const sortedSongs = this.sortSongs([...groupSongs], sortBy, sortDirection);

      let name = key;
      if (validGroupBy === 'album') {
        name = sortedSongs[0]?.album || 'Unknown Album';
      } else if (validGroupBy === 'artist') {
        name = formatArtistNames(sortedSongs[0]?.primary_artists || []);
      } else if (validGroupBy === 'year') {
        name = key === '0' ? 'Unknown Year' : key;
      } else if (validGroupBy === 'duration') {
        const durationNames: Record<string, string> = {
          short: 'Short (< 3 min)',
          medium: 'Medium (3-5 min)',
          long: 'Long (> 5 min)',
        };
        name = durationNames[key] || key;
      }

      groups.push({
        key,
        name,
        songs: sortedSongs,
      });
    });

    return groups;
  }

  private sortSongs(songs: Song[], sortBy: string, sortDirection: 'asc' | 'desc'): Song[] {
    const multiplier = sortDirection === 'desc' ? -1 : 1;

    return songs.sort((a, b) => {
      let comparison = 0;

      switch (sortBy) {
        case 'title':
          comparison = (a.title || '').localeCompare(b.title || '');
          break;
        case 'duration':
          comparison = (a.duration || 0) - (b.duration || 0);
          break;
        case 'format':
          comparison = (a.path.split('.').pop()?.toUpperCase() || 'Unknown').localeCompare(
            b.path.split('.').pop()?.toUpperCase() || 'Unknown',
          );
          break;
        case 'artist':
          comparison = formatArtistNames(a.primary_artists || []).localeCompare(
            formatArtistNames(b.primary_artists || []),
          );
          break;
        case 'album':
          comparison = (a.album || '').localeCompare(b.album || '');
          if (comparison === 0) {
            comparison = a.track_number - b.track_number;
          }
          break;
        case 'year':
          comparison = (a.year || 0) - (b.year || 0);
          if (comparison === 0) {
            comparison = (a.album || '').localeCompare(b.album || '');
            if (comparison === 0) {
              comparison = a.track_number - b.track_number;
            }
          }
          break;
        default:
          comparison = (a.album || '').localeCompare(b.album || '');
          if (comparison === 0) {
            comparison = a.track_number - b.track_number;
          }
      }

      return multiplier * comparison;
    });
  }
}
