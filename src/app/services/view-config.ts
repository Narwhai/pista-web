import { Injectable, signal, computed, Signal, effect } from '@angular/core';

// View levels determine available grouping/sorting options
export type ViewLevel = 'album' | 'song' | 'playlist';

// View layout modes for album lists
export type ViewLayout = 'grid' | 'list';

// Album-level grouping options
export type AlbumGroupBy = 'artist' | 'year' | 'genre' | 'release_type' | 'none';

// Song-level grouping options
export type SongGroupBy =
  | 'artist'
  | 'album'
  | 'year'
  | 'duration'
  | 'producers'
  | 'engineers'
  | 'composers'
  | 'lyricists'
  | 'format'
  | 'none';

// Album-level sorting options
export type AlbumSortBy = 'artist' | 'year' | 'track_count' | 'duration';

// Song-level sorting options
export type SongSortBy = 'title' | 'duration' | 'format' | 'bpm' | 'artist' | 'album' | 'year';

// Legacy types for backward compatibility
export type GroupBy = 'none' | 'album_artist' | 'album' | 'year';
export type SortBy = 'title' | 'album_artist' | 'album' | 'year';
export type GroupSortBy = 'name' | 'year' | 'track_count';
export type ViewMode = 'table' | 'album';

// Stored config for each view instance
export interface ViewConfig {
  level: ViewLevel;
  groupBy: string;
  groupSortDirection: 'asc' | 'desc';
  sortBy: string;
  sortDirection: 'asc' | 'desc';
  layout?: ViewLayout;
  columns?: string[];
}

// Default configs per view level
const DEFAULT_ALBUM_CONFIG: ViewConfig = {
  level: 'album',
  groupBy: 'artist',
  groupSortDirection: 'asc',
  sortBy: 'artist',
  sortDirection: 'asc',
  layout: 'grid',
};

const DEFAULT_SONG_CONFIG: ViewConfig = {
  level: 'song',
  groupBy: 'none',
  groupSortDirection: 'asc',
  sortBy: 'title',
  sortDirection: 'asc',
};

const DEFAULT_PLAYLIST_CONFIG: ViewConfig = {
  level: 'playlist',
  groupBy: 'none',
  groupSortDirection: 'asc',
  sortBy: 'title',
  sortDirection: 'asc',
  layout: 'grid',
};

// Available options per level
export const ALBUM_GROUP_BY_OPTIONS: AlbumGroupBy[] = [
  'artist',
  'year',
  'genre',
  'release_type',
  'none',
];
export const ALBUM_SORT_BY_OPTIONS: AlbumSortBy[] = ['artist', 'year', 'track_count', 'duration'];
export const SONG_GROUP_BY_OPTIONS: SongGroupBy[] = [
  'artist',
  'album',
  'year',
  'duration',
  'producers',
  'engineers',
  'composers',
  'lyricists',
  'format',
  'none',
];
export const SONG_SORT_BY_OPTIONS: SongSortBy[] = [
  'title',
  'duration',
  'format',
  'bpm',
  'artist',
  'album',
  'year',
];

// Label mappings for display
export const GROUP_BY_LABELS: Record<string, string> = {
  none: 'None',
  artist: 'Artist',
  album: 'Album',
  year: 'Year',
  duration: 'Duration',
  genre: 'Genre',
  release_type: 'Release Type',
  producers: 'Producers',
  engineers: 'Engineers',
  composers: 'Composers',
  lyricists: 'Lyricists',
  format: 'Format',
};

export const SORT_BY_LABELS: Record<string, string> = {
  artist: 'Artist',
  year: 'Year',
  track_count: 'Track Count',
  duration: 'Duration',
  bpm: 'BPM',
  title: 'Title',
  album: 'Album',
  format: 'Format',
};

export const SORT_DIRECTION_LABELS: Record<string, string> = {
  asc: 'Ascending',
  desc: 'Descending',
};

const STORAGE_KEY = 'viewConfigs';

@Injectable({
  providedIn: 'root',
})
export class ViewConfigService {
  // View ID -> config signal mapping
  private configs = new Map<string, Signal<ViewConfig>>();
  private configSignals = new Map<string, ReturnType<typeof signal<ViewConfig>>>();

  // Legacy signals for backward compatibility (used by library view)
  viewMode = signal<ViewMode>('album');
  groupBy = signal<GroupBy>('album_artist');
  lastGroupBy = signal<GroupBy>('album_artist');
  sortBy = signal<SortBy>('album_artist');
  groupSortBy = signal<GroupSortBy>('name');
  groupSortDirection = signal<'asc' | 'desc'>('asc');

  showArtist = signal(true);
  showAlbum = signal(true);
  showYear = signal(true);
  showGenre = signal(true);
  showDuration = signal(true);
  showProducer = signal(true);
  showEngineer = signal(true);

  // Computed signals for library view that map from new config to legacy
  libraryViewMode = computed<ViewMode>(() => {
    const config = this.getConfig('library')();
    return config.level === 'album' ? 'album' : 'table';
  });

  libraryGroupBy = computed<GroupBy>(() => {
    const config = this.getConfig('library')();
    return this.mapGroupByToLegacy(config.groupBy);
  });

  librarySortBy = computed<SortBy>(() => {
    const config = this.getConfig('library')();
    return this.mapSortByToLegacy(config.sortBy, config.level);
  });

  libraryGroupSortBy = computed<GroupSortBy>(() => {
    const config = this.getConfig('library')();
    return this.mapSortByToGroupSortBy(config.sortBy);
  });

  libraryGroupSortDirection = computed<'asc' | 'desc'>(() => {
    const config = this.getConfig('library')();
    return config.groupSortDirection;
  });

  constructor() {
    this.loadFromStorage();
    this.syncLegacySignals();
  }

  // Keep legacy signals in sync with library viewId config
  private syncLegacySignals(): void {
    // Effect to sync new config to legacy signals
    effect(() => {
      const config = this.getConfig('library')();

      // Map level to viewMode
      const viewMode: ViewMode = config.level === 'album' ? 'album' : 'table';
      if (this.viewMode() !== viewMode) {
        this.viewMode.set(viewMode);
      }

      // Map groupBy
      const groupBy = this.mapGroupByToLegacy(config.groupBy);
      if (this.groupBy() !== groupBy) {
        this.groupBy.set(groupBy);
        if (groupBy !== 'none') {
          this.lastGroupBy.set(groupBy);
        }
      }

      // Map sortBy
      const sortBy = this.mapSortByToLegacy(config.sortBy, config.level);
      if (this.sortBy() !== sortBy) {
        this.sortBy.set(sortBy);
      }

      // Map groupSortBy (for album view sorting of groups)
      const groupSortBy = this.mapSortByToGroupSortBy(config.sortBy);
      if (this.groupSortBy() !== groupSortBy) {
        this.groupSortBy.set(groupSortBy);
      }

      // Map groupSortDirection (for group ordering)
      if (this.groupSortDirection() !== config.groupSortDirection) {
        this.groupSortDirection.set(config.groupSortDirection);
      }
    });
  }

  // Mapping functions between new and legacy formats
  private mapGroupByToLegacy(groupBy: string): GroupBy {
    const mapping: Record<string, GroupBy> = {
      artist: 'album_artist',
      album: 'album',
      year: 'year',
      none: 'none',
      // Legacy values pass through
      album_artist: 'album_artist',
    };
    return mapping[groupBy] || 'none';
  }

  private mapGroupByFromLegacy(groupBy: GroupBy): string {
    const mapping: Record<GroupBy, string> = {
      album_artist: 'artist',
      album: 'album',
      year: 'year',
      none: 'none',
    };
    return mapping[groupBy];
  }

  private normalizeGroupBy(value: string | undefined, level: ViewLevel, fallback: string): string {
    if (!value) return fallback;
    const normalized = value === 'album_artist' ? 'artist' : value;
    const options: string[] =
      level === 'album'
        ? [...ALBUM_GROUP_BY_OPTIONS]
        : level === 'song'
          ? [...SONG_GROUP_BY_OPTIONS]
          : ['none'];
    return options.includes(normalized) ? normalized : fallback;
  }

  private normalizeSortBy(value: string | undefined, level: ViewLevel, fallback: string): string {
    if (!value) return fallback;
    const normalized = value === 'album_artist' ? 'artist' : value;
    const options: string[] =
      level === 'album'
        ? [...ALBUM_SORT_BY_OPTIONS]
        : level === 'song'
          ? [...SONG_SORT_BY_OPTIONS]
          : ['title'];
    return options.includes(normalized) ? normalized : fallback;
  }

  private normalizeConfig(raw: Partial<ViewConfig>): ViewConfig {
    const level: ViewLevel =
      raw.level === 'song' || raw.level === 'album' || raw.level === 'playlist'
        ? raw.level
        : 'album';
    const defaults =
      level === 'album'
        ? DEFAULT_ALBUM_CONFIG
        : level === 'song'
          ? DEFAULT_SONG_CONFIG
          : DEFAULT_PLAYLIST_CONFIG;
    const layout = raw.layout === 'list' || raw.layout === 'grid' ? raw.layout : defaults.layout;
    return {
      level,
      groupBy: this.normalizeGroupBy(raw.groupBy, level, defaults.groupBy),
      groupSortDirection: raw.groupSortDirection === 'desc' ? 'desc' : 'asc',
      sortBy: this.normalizeSortBy(raw.sortBy, level, defaults.sortBy),
      sortDirection: raw.sortDirection === 'desc' ? 'desc' : 'asc',
      layout,
      columns: Array.isArray(raw.columns) ? raw.columns : undefined,
    };
  }

  private mapSortByToLegacy(sortBy: string, level: ViewLevel): SortBy {
    const mapping: Record<string, SortBy> = {
      artist: 'album_artist',
      album: 'album',
      year: 'year',
      title: 'title',
      // Legacy values pass through
      album_artist: 'album_artist',
    };
    return mapping[sortBy] || (level === 'album' ? 'album_artist' : 'title');
  }

  private mapSortByToGroupSortBy(sortBy: string): GroupSortBy {
    const mapping: Record<string, GroupSortBy> = {
      artist: 'name',
      year: 'year',
      track_count: 'track_count',
      name: 'name',
    };
    return mapping[sortBy] || 'name';
  }

  // Get or create config for a view ID
  getConfig(viewId: string): Signal<ViewConfig> {
    if (!this.configs.has(viewId)) {
      const stored = this.loadConfigFromStorage(viewId);
      const configSignal = signal<ViewConfig>(stored);
      this.configSignals.set(viewId, configSignal);
      this.configs.set(viewId, configSignal.asReadonly());
    }
    return this.configs.get(viewId)!;
  }

  // Get mutable config signal (internal use)
  private getConfigSignal(viewId: string): ReturnType<typeof signal<ViewConfig>> {
    if (!this.configSignals.has(viewId)) {
      this.getConfig(viewId); // This creates the signal
    }
    return this.configSignals.get(viewId)!;
  }

  // Update config
  setLevel(viewId: string, level: ViewLevel): void {
    const signal = this.getConfigSignal(viewId);
    const defaults =
      level === 'album'
        ? DEFAULT_ALBUM_CONFIG
        : level === 'song'
          ? DEFAULT_SONG_CONFIG
          : DEFAULT_PLAYLIST_CONFIG;

    // Update level and reset groupBy/sortBy to appropriate defaults
    const newConfig: ViewConfig = {
      level,
      groupBy: defaults.groupBy,
      groupSortDirection: defaults.groupSortDirection,
      sortBy: defaults.sortBy,
      sortDirection: defaults.sortDirection,
      layout: defaults.layout,
      columns: undefined,
    };
    signal.set(newConfig);
    this.saveToStorage(viewId, newConfig);
  }

  setGroupBy(viewId: string, groupBy: string): void {
    const signal = this.getConfigSignal(viewId);
    const current = signal();
    const newConfig = { ...current, groupBy };
    signal.set(newConfig);
    this.saveToStorage(viewId, newConfig);
  }

  setSortBy(viewId: string, sortBy: string): void {
    const signal = this.getConfigSignal(viewId);
    const current = signal();
    const newConfig = { ...current, sortBy };
    signal.set(newConfig);
    this.saveToStorage(viewId, newConfig);
  }

  setSortDirection(viewId: string, sortDirection: 'asc' | 'desc'): void {
    const signal = this.getConfigSignal(viewId);
    const current = signal();
    const newConfig = { ...current, sortDirection };
    signal.set(newConfig);
    this.saveToStorage(viewId, newConfig);
  }

  setGroupSortDirection(viewId: string, groupSortDirection: 'asc' | 'desc'): void {
    const signal = this.getConfigSignal(viewId);
    const current = signal();
    const newConfig = { ...current, groupSortDirection };
    signal.set(newConfig);
    this.saveToStorage(viewId, newConfig);
  }

  setLayout(viewId: string, layout: ViewLayout): void {
    const signal = this.getConfigSignal(viewId);
    const current = signal();
    const newConfig = { ...current, layout };
    signal.set(newConfig);
    this.saveToStorage(viewId, newConfig);
  }

  setColumns(viewId: string, columns: string[]): void {
    const signal = this.getConfigSignal(viewId);
    const current = signal();
    const newConfig = { ...current, columns };
    signal.set(newConfig);
    this.saveToStorage(viewId, newConfig);
  }

  setConfig(viewId: string, config: Partial<ViewConfig>): void {
    const signal = this.getConfigSignal(viewId);
    const current = signal();
    const newConfig = { ...current, ...config };
    signal.set(newConfig);
    this.saveToStorage(viewId, newConfig);
  }

  // Reset config to defaults
  resetConfig(viewId: string, level: ViewLevel = 'album'): void {
    const defaults =
      level === 'album'
        ? DEFAULT_ALBUM_CONFIG
        : level === 'song'
          ? DEFAULT_SONG_CONFIG
          : DEFAULT_PLAYLIST_CONFIG;
    const signal = this.getConfigSignal(viewId);
    signal.set({ ...defaults });
    this.saveToStorage(viewId, { ...defaults });
  }

  // Clear all stored configs (for debugging/reset)
  clearAll(): void {
    localStorage.removeItem(STORAGE_KEY);
    this.configs.clear();
    this.configSignals.clear();
  }

  // Get available groupBy options for a level
  getGroupByOptions(level: ViewLevel): string[] {
    return level === 'album'
      ? ALBUM_GROUP_BY_OPTIONS
      : level === 'song'
        ? SONG_GROUP_BY_OPTIONS
        : ['none'];
  }

  // Get available sortBy options for a level
  getSortByOptions(level: ViewLevel): string[] {
    return level === 'album'
      ? ALBUM_SORT_BY_OPTIONS
      : level === 'song'
        ? SONG_SORT_BY_OPTIONS
        : ['title'];
  }

  // Legacy methods for backward compatibility
  setViewMode(mode: ViewMode) {
    this.viewMode.set(mode);
  }

  setGroupByLegacy(group: GroupBy) {
    this.groupBy.set(group);
    if (group !== 'none') {
      this.lastGroupBy.set(group);
    }
  }

  setSortByLegacy(sort: SortBy) {
    this.sortBy.set(sort);
  }

  setGroupSortBy(sort: GroupSortBy) {
    this.groupSortBy.set(sort);
  }

  setGroupSortDirectionLegacy(direction: 'asc' | 'desc') {
    this.groupSortDirection.set(direction);
  }

  // Private storage methods
  private loadFromStorage(): void {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        // Pre-populate any existing configs
        Object.entries(parsed).forEach(([viewId, config]) => {
          const loadedConfig = this.normalizeConfig(config as Partial<ViewConfig>);
          const configSignal = signal<ViewConfig>(loadedConfig);
          this.configSignals.set(viewId, configSignal);
          this.configs.set(viewId, configSignal.asReadonly());
        });
      }
    } catch (e) {
      console.warn('Failed to load view configs from storage:', e);
    }
  }

  private loadConfigFromStorage(viewId: string): ViewConfig {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed[viewId]) {
          return this.normalizeConfig(parsed[viewId] as Partial<ViewConfig>);
        }
      }
    } catch (e) {
      console.warn('Failed to load view config from storage:', e);
    }
    // Return default config
    return { ...DEFAULT_ALBUM_CONFIG };
  }

  private saveToStorage(viewId: string, config: ViewConfig): void {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      const parsed = stored ? JSON.parse(stored) : {};
      parsed[viewId] = config;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
    } catch (e) {
      console.warn('Failed to save view config to storage:', e);
    }
  }
}
