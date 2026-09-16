import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';

import { LibraryService } from '../../services/library';
import { ViewConfigService, ViewConfig } from '../../services/view-config';
import { AudioService } from '../../services/audio';
import {
  compareDurations,
  durationGroup,
  knownDuration,
  sumSongDurations,
} from '../../services/time-utils';
import { BpmService } from '../../services/bpm';
import { PlaylistsService } from '../../services/playlists';
import { Song } from '../../_shared/models/song';
import { TracklistComponent, TracklistColumn } from '../shared/tracklist/tracklist';
import { LibrarySearchComponent } from '../shared/library-search/library-search';
import { ViewControlsComponent, BpmFilterRange } from '../view-controls/view-controls';
import { formatArtistNames } from '../../services/artist-utils';

interface SongGroup {
  key: string;
  name: string;
  songs: Song[];
}

@Component({
  selector: 'app-library-songs',
  standalone: true,
  imports: [TracklistComponent, LibrarySearchComponent, ViewControlsComponent],
  templateUrl: './library-songs.html',
  styleUrl: './library-songs.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LibrarySongsComponent {
  private library = inject(LibraryService);
  private configService = inject(ViewConfigService);
  private audio = inject(AudioService);
  private bpm = inject(BpmService);
  private playlists = inject(PlaylistsService);
  private wasAnalyzing = false;

  songsConfig = computed(() => this.configService.getConfig('library-songs')());
  protected readonly playlistSaving = signal(false);
  protected readonly playlistSaveMessage = signal<string | null>(null);
  protected readonly playlistSaveError = signal<string | null>(null);

  // BPM filter state — applied when user clicks Search in view-controls
  protected readonly appliedBpmRange = signal<BpmFilterRange | null>(null);
  protected readonly hasBpmFilter = computed(() => this.appliedBpmRange() !== null);
  protected readonly filteredSongs = computed(() =>
    this.applyBpmFilter(this.library.songs(), this.appliedBpmRange()),
  );
  protected readonly totalSongCount = computed(() => this.library.songs().length);
  protected readonly filteredSongCount = computed(() => this.filteredSongs().length);

  constructor() {
    effect(() => {
      const config = this.configService.getConfig('library-songs')();
      const needsLevel = config.level !== 'song';
      const savedCols = config.columns as TracklistColumn[] | undefined;
      const needsColumns = !savedCols || savedCols.length === 0;

      if (needsLevel || needsColumns) {
        this.configService.setConfig('library-songs', {
          ...(needsLevel ? { level: 'song' as const } : {}),
          ...(needsColumns ? { columns: this.defaultColumns } : {}),
        });
      } else {
        // Ensure any column that is both a default and available is present in
        // the saved selection. This makes newly-added default columns appear
        // automatically for users who already have a saved config.
        const missingCols = this.defaultColumns.filter(
          (col) => this.availableColumns.includes(col) && !savedCols!.includes(col),
        );
        if (missingCols.length > 0) {
          this.configService.setColumns('library-songs', [...savedCols!, ...missingCols]);
        }
      }
    });

    // Refresh library when BPM analysis completes (may be started from Settings)
    effect(() => {
      const analyzing = this.bpm.status()?.analyzing ?? false;
      if (this.wasAnalyzing && !analyzing) {
        void this.library.refreshLibrary();
      }
      this.wasAnalyzing = analyzing;
    });
  }

  defaultColumns: TracklistColumn[] = [
    'cover',
    'artist',
    'album',
    'duration',
    'format',
    'producers',
    'engineers',
    'composers',
    'lyricists',
    'play_count',
  ];

  availableColumns: TracklistColumn[] = [
    'cover',
    'album',
    'artist',
    'duration',
    'format',
    'bpm',
    'play_count',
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

  songGroups = computed(() => this.groupAndSortSongs(this.filteredSongs(), this.songsConfig()));

  playSong(song: Song, songs: Song[]): void {
    void this.audio.startSource(songs, song, {
      sourceKind: 'library',
      sourceDisplay: 'Library',
    });
  }

  onColumnsChange(columns: TracklistColumn[]): void {
    this.configService.setColumns('library-songs', columns);
  }

  protected onBpmFilterApply(range: BpmFilterRange | null): void {
    this.appliedBpmRange.set(range);
    // Clear any previous playlist save messages when filter changes
    this.playlistSaveMessage.set(null);
    this.playlistSaveError.set(null);
  }

  protected async saveFilteredSongsAsPlaylist(): Promise<void> {
    const range = this.appliedBpmRange();
    const songs = this.filteredSongs();
    if (!range || songs.length === 0) {
      return;
    }

    this.playlistSaving.set(true);
    this.playlistSaveMessage.set(null);
    this.playlistSaveError.set(null);

    try {
      const playlist = await this.playlists.createPlaylist(this.getBpmPlaylistName(range));
      await this.playlists.addSongs(
        playlist.id,
        songs.map((song) => song.id),
      );
      this.playlistSaveMessage.set(
        `Created playlist "${playlist.name}" with ${songs.length} songs.`,
      );
    } catch (error) {
      console.error('Failed to create BPM playlist', error);
      this.playlistSaveError.set('Failed to create BPM playlist');
    } finally {
      this.playlistSaving.set(false);
    }
  }

  private groupAndSortSongs(songs: Song[], config: ViewConfig): SongGroup[] {
    if (!songs || songs.length === 0) {
      return [];
    }

    const { groupBy, sortBy, sortDirection, groupSortDirection } = config;
    const groupMultiplier = groupSortDirection === 'desc' ? -1 : 1;

    const groups = this.groupSongs(songs, groupBy, sortBy, sortDirection);

    groups.sort((a, b) => {
      if (sortBy === 'bpm') {
        return this.compareNullableNumbers(
          this.averageBpm(a.songs),
          this.averageBpm(b.songs),
          groupSortDirection,
        );
      }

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
          return compareDurations(
            sumSongDurations(a.songs),
            sumSongDurations(b.songs),
            groupSortDirection,
          );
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
          key = durationGroup(song.duration);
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
          unknown: 'Unknown duration',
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
      if (sortBy === 'bpm') {
        return this.compareNullableNumbers(a.bpm, b.bpm, sortDirection);
      }

      let comparison = 0;

      switch (sortBy) {
        case 'title':
          comparison = (a.title || '').localeCompare(b.title || '');
          break;
        case 'duration':
          return compareDurations(
            knownDuration(a.duration),
            knownDuration(b.duration),
            sortDirection,
          );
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

  private applyBpmFilter(songs: Song[], range: BpmFilterRange | null): Song[] {
    if (!range) {
      return songs;
    }

    return songs.filter((song) => {
      if (song.bpm == null) {
        return false;
      }

      const bpm = Math.round(song.bpm);

      if (range.min != null && bpm < range.min) {
        return false;
      }

      if (range.max != null && bpm > range.max) {
        return false;
      }

      return true;
    });
  }

  private compareNullableNumbers(
    a: number | null | undefined,
    b: number | null | undefined,
    direction: 'asc' | 'desc',
  ): number {
    const aMissing = a == null || Number.isNaN(a);
    const bMissing = b == null || Number.isNaN(b);

    if (aMissing && bMissing) {
      return 0;
    }

    if (aMissing) {
      return 1;
    }

    if (bMissing) {
      return -1;
    }

    return direction === 'desc' ? b - a : a - b;
  }

  private averageBpm(songs: Song[]): number | null {
    const bpms = songs.flatMap((song) => (song.bpm == null ? [] : [song.bpm]));
    if (bpms.length === 0) {
      return null;
    }

    return bpms.reduce((sum, bpm) => sum + bpm, 0) / bpms.length;
  }

  private getBpmPlaylistName(range: BpmFilterRange): string {
    const formatPart = (value: number | undefined) => {
      if (value == null) {
        return '';
      }

      return Number.isInteger(value) ? `${value}` : value.toFixed(1);
    };

    if (range.min != null && range.max != null) {
      return `BPM ${formatPart(range.min)}-${formatPart(range.max)}`;
    }

    if (range.min != null) {
      return `BPM ${formatPart(range.min)}+`;
    }

    return `BPM up to ${formatPart(range.max)}`;
  }
}
