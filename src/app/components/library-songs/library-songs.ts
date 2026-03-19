import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { LibraryService } from '../../services/library';
import { ViewConfigService, ViewConfig } from '../../services/view-config';
import { AudioService } from '../../services/audio';
import { BpmService } from '../../services/bpm';
import { PlaylistsService } from '../../services/playlists';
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
  imports: [TracklistComponent, ViewControlsComponent, FormsModule],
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
  protected readonly bpmStatus = this.bpm.status;
  protected readonly bpmDistribution = this.bpm.distribution;
  protected readonly bpmStatusLoading = this.bpm.loading;
  protected readonly bpmAnalysisStarting = this.bpm.starting;
  protected readonly bpmStatusError = this.bpm.error;
  protected readonly playlistSaving = signal(false);
  protected readonly playlistSaveMessage = signal<string | null>(null);
  protected readonly playlistSaveError = signal<string | null>(null);
  protected readonly minBpmInput = signal('');
  protected readonly maxBpmInput = signal('');
  protected readonly bpmRange = computed(() => this.getNormalizedBpmRange());
  protected readonly hasBpmFilter = computed(() => this.bpmRange() !== null);
  protected readonly filteredSongs = computed(() =>
    this.applyBpmFilter(this.library.songs(), this.bpmRange()),
  );
  protected readonly totalSongCount = computed(() => this.library.songs().length);
  protected readonly filteredSongCount = computed(() => this.filteredSongs().length);
  protected readonly bpmCoverageLabel = computed(() => {
    const status = this.bpmStatus();
    if (!status || status.total === 0) {
      return 'No BPM data yet';
    }

    return `${status.analyzed}/${status.total} with BPM`;
  });
  protected readonly bpmDistributionEntries = computed(() => {
    const distribution = this.bpmDistribution();
    const order = ['0-59', '60-79', '80-99', '100-119', '120-139', '140-159', '160-179', '180-199', '200+'];
    const maxCount = Math.max(0, ...order.map((label) => distribution[label] ?? 0));

    return order.map((label) => {
      const count = distribution[label] ?? 0;
      return {
        label,
        count,
        widthPercent: maxCount > 0 ? (count / maxCount) * 100 : 0,
      };
    });
  });
  protected readonly hasBpmDistribution = computed(() =>
    this.bpmDistributionEntries().some((entry) => entry.count > 0),
  );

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

    effect(() => {
      const analyzing = this.bpmStatus()?.analyzing ?? false;
      if (this.wasAnalyzing && !analyzing) {
        void this.library.refreshLibrary();
      }
      this.wasAnalyzing = analyzing;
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
    'bpm',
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

  playSong(song: Song, playlist: Song[]): void {
    this.audio.playSong(song, playlist);
  }

  onColumnsChange(columns: TracklistColumn[]): void {
    this.configService.setColumns('library-songs', columns);
  }

  protected onMinBpmChange(value: string): void {
    this.minBpmInput.set(value);
  }

  protected onMaxBpmChange(value: string): void {
    this.maxBpmInput.set(value);
  }

  protected clearBpmFilter(): void {
    this.minBpmInput.set('');
    this.maxBpmInput.set('');
  }

  protected async startBpmAnalysis(): Promise<void> {
    const started = await this.bpm.startAnalysis();
    if (started) {
      await this.bpm.refreshStatus();
    }
  }

  protected async saveFilteredSongsAsPlaylist(): Promise<void> {
    const range = this.bpmRange();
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
      this.playlistSaveMessage.set(`Created playlist “${playlist.name}” with ${songs.length} songs.`);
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
      if (sortBy === 'bpm') {
        return this.compareNullableNumbers(a.bpm, b.bpm, sortDirection);
      }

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

  private getNormalizedBpmRange(): { min?: number; max?: number } | null {
    const min = this.parsePositiveNumber(this.minBpmInput());
    const max = this.parsePositiveNumber(this.maxBpmInput());

    if (min === null && max === null) {
      return null;
    }

    if (min !== null && max !== null && min > max) {
      return { min: max, max: min };
    }

    return {
      min: min ?? undefined,
      max: max ?? undefined,
    };
  }

  private applyBpmFilter(
    songs: Song[],
    range: { min?: number; max?: number } | null,
  ): Song[] {
    if (!range) {
      return songs;
    }

    return songs.filter((song) => {
      if (song.bpm == null) {
        return false;
      }

      if (range.min != null && song.bpm < range.min) {
        return false;
      }

      if (range.max != null && song.bpm > range.max) {
        return false;
      }

      return true;
    });
  }

  private parsePositiveNumber(value: string): number | null {
    const trimmed = value.trim();
    if (!trimmed) {
      return null;
    }

    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return null;
    }

    return parsed;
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

  private getBpmPlaylistName(range: { min?: number; max?: number }): string {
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
