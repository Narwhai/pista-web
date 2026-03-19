import { ChangeDetectionStrategy, Component, inject, computed, signal, effect, input, output } from '@angular/core';
import { Router } from '@angular/router';
import {
  createAngularTable,
  getCoreRowModel,
  getSortedRowModel,
  type ColumnDef,
  type SortingState,
  type ColumnSizingState,
  type VisibilityState,
  type ColumnOrderState,
} from '@tanstack/angular-table';
import { CdkDragDrop, DragDropModule } from '@angular/cdk/drag-drop';
import { Song } from '../../../_shared/models/song';
import { AudioService } from '../../../services/audio';
import { PlaylistsService } from '../../../services/playlists';
import { SongTitleComponent } from '../song-title/song-title';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';

import { CreditEntry } from '../../../_shared/models/song';
import { PlaylistSummary } from '../../../_shared/models/playlist';

export type TracklistColumn =
  | 'cover'
  | 'album'
  | 'artist'
  | 'duration'
  | 'format'
  | 'producers'
  | 'engineers'
  | 'composers'
  | 'lyricists'
  | 'languages'
  | 'release_country'
  | 'roles';

@Component({
  selector: 'app-tracklist',
  standalone: true,
  imports: [SongTitleComponent, FormsModule, LucideAngularModule, DragDropModule],
  templateUrl: './tracklist.html',
  styleUrl: './tracklist.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TracklistComponent {
  songs = input<Song[]>([]);
  creditEntries = input<CreditEntry[]>([]);
  columns = input<TracklistColumn[]>([
    'cover',
    'duration',
    'format',
    'producers',
    'engineers',
    'composers',
    'lyricists',
  ]);
  visibleColumns = input<TracklistColumn[] | null>(null);
  showHeader = input(true);
  showTrackNumber = input(true);
  showColumnMenu = input(true);
  dragDropEnabled = input(false);
  dragDropData = input<Song[]>([]);
  disableSorting = input(false);
  useRowIndexForTrackNumber = input(false);

  readonly songClick = output<Song>();
  readonly songDoubleClick = output<Song>();
  readonly columnsChange = output<TracklistColumn[]>();
  readonly dragDrop = output<CdkDragDrop<Song[]>>();

  audio = inject(AudioService);
  private router = inject(Router);
  private playlistsService = inject(PlaylistsService);

  // TanStack Table State
  sorting = signal<SortingState>([]);
  columnSizing = signal<ColumnSizingState>({});
  columnVisibility = signal<VisibilityState>({});
  columnOrder = signal<ColumnOrderState>([]);
  columnMenuOpen = signal(false);
  rowMenuSongId = signal<number | null>(null);
  playlistActionLoading = signal<number | null>(null);
  playlistModalSong = signal<Song | null>(null);
  playlistFilter = signal('');
  failedArtwork = signal<Set<number>>(new Set());
  failedPlaylistArtwork = signal<Set<string>>(new Set());
  private internalVisibleColumns = signal<TracklistColumn[] | null>(null);

  private stableColumns = computed(() => this.columns(), {
    equal: (a, b) => this.areColumnsEqual(a, b),
  });

  private selectedColumns = computed(() => {
    const visibleColumns = this.visibleColumns();
    if (visibleColumns !== null) {
      return visibleColumns;
    }

    return this.internalVisibleColumns() ?? this.stableColumns();
  });

  private effectiveColumnVisibility = computed<VisibilityState>(() => {
    const columns = this.stableColumns();
    const selectedColumns = this.selectedColumns();
    const roleData = this.hasRoleDataComputed();

    return {
      trackNumber: this.showTrackNumber(),
      title: true,
      cover: columns.includes('cover') && selectedColumns.includes('cover'),
      album: columns.includes('album') && selectedColumns.includes('album'),
      duration: columns.includes('duration') && selectedColumns.includes('duration'),
      format: columns.includes('format') && selectedColumns.includes('format'),
      roles: columns.includes('roles') && selectedColumns.includes('roles'),
      languages: columns.includes('languages') && selectedColumns.includes('languages'),
      release_country:
        columns.includes('release_country') && selectedColumns.includes('release_country'),
      producers:
        columns.includes('producers') &&
        selectedColumns.includes('producers') &&
        roleData.producers,
      engineers:
        columns.includes('engineers') &&
        selectedColumns.includes('engineers') &&
        roleData.engineers,
      composers:
        columns.includes('composers') &&
        selectedColumns.includes('composers') &&
        roleData.composers,
      lyricists:
        columns.includes('lyricists') &&
        selectedColumns.includes('lyricists') &&
        roleData.lyricists,
    };
  });

  private columnDefs = computed(() => this.buildColumnDefs());
  private preferredColumnOrder = computed(() => this.getPreferredColumnOrder());

  toggleColumnMenu(event: Event): void {
    if (!this.showColumnMenu()) {
      return;
    }

    event.stopPropagation();
    this.columnMenuOpen.set(!this.columnMenuOpen());
  }

  onContainerClick(): void {
    if (this.columnMenuOpen()) {
      this.columnMenuOpen.set(false);
    }

    if (this.rowMenuSongId() !== null) {
      this.closeRowMenu();
    }
  }

  // Track which columns have data (for auto-show/hide)
  hasRoleDataComputed = computed(() => {
    const songs = this.songs();
    return {
      producers: songs.some((song) => song.producers && song.producers.length > 0),
      engineers: songs.some((song) => song.engineers && song.engineers.length > 0),
      composers: songs.some((song) => song.composers && song.composers.length > 0),
      lyricists: songs.some((song) => song.lyricists && song.lyricists.length > 0),
    };
  }, {
    equal: (a, b) =>
      a.producers === b.producers &&
      a.engineers === b.engineers &&
      a.composers === b.composers &&
      a.lyricists === b.lyricists,
  });

  constructor() {
    // Create the table once
    this.table = this.createTable();

    effect(() => {
      this.columnVisibility.set(this.effectiveColumnVisibility());
      this.columnOrder.set(this.preferredColumnOrder());
    });
  }

  // Column Definitions - simple accessor functions
  private buildColumnDefs(): ColumnDef<Song, unknown>[] {
    const defs: ColumnDef<Song, unknown>[] = [];

    // Track number column
    if (this.showTrackNumber()) {
      defs.push({
        id: 'trackNumber',
        header: '#',
        size: 40,
        enableSorting: !this.disableSorting(),
        enableResizing: false,
        accessorFn: (row, index) =>
          this.useRowIndexForTrackNumber() ? index + 1 : row.track_number,
      });
    }

    // Cover column
    if (this.stableColumns().includes('cover')) {
      defs.push({
        id: 'cover',
        header: 'Cover',
        size: 50,
        enableSorting: false,
        enableResizing: true,
        accessorFn: (row) => row.album_id,
      });
    }

    // Title column
    defs.push({
      id: 'title',
      header: 'Title',
      size: 300,
      minSize: 150,
      enableSorting: !this.disableSorting(),
      enableResizing: true,
      accessorFn: (row) => row.title,
    });

    // Album column
    if (this.stableColumns().includes('album')) {
      defs.push({
        id: 'album',
        header: 'Album',
        size: 200,
        minSize: 100,
        enableSorting: !this.disableSorting(),
        enableResizing: true,
        accessorFn: (row) => row.album,
      });
    }

    // Duration column
    if (this.stableColumns().includes('duration')) {
      defs.push({
        id: 'duration',
        header: 'Length',
        size: 96,
        minSize: 88,
        maxSize: 112,
        enableSorting: !this.disableSorting(),
        enableResizing: true,
        accessorFn: (row) => row.duration,
      });
    }

    // Format column
    if (this.stableColumns().includes('format')) {
      defs.push({
        id: 'format',
        header: 'Format',
        size: 70,
        minSize: 60,
        enableSorting: !this.disableSorting(),
        enableResizing: true,
        accessorFn: (row) => this.getFileFormat(row.path),
      });
    }

    // Role columns - dynamic visibility
    if (this.stableColumns().includes('producers')) {
      defs.push({
        id: 'producers',
        header: 'Producers',
        size: 150,
        minSize: 100,
        enableSorting: false,
        enableResizing: true,
        accessorFn: (row) => row.producers,
      });
    }

    if (this.stableColumns().includes('engineers')) {
      defs.push({
        id: 'engineers',
        header: 'Engineers',
        size: 150,
        minSize: 100,
        enableSorting: false,
        enableResizing: true,
        accessorFn: (row) => row.engineers,
      });
    }

    if (this.stableColumns().includes('composers')) {
      defs.push({
        id: 'composers',
        header: 'Composers',
        size: 150,
        minSize: 100,
        enableSorting: false,
        enableResizing: true,
        accessorFn: (row) => row.composers,
      });
    }

    if (this.stableColumns().includes('lyricists')) {
      defs.push({
        id: 'lyricists',
        header: 'Lyricists',
        size: 150,
        minSize: 100,
        enableSorting: false,
        enableResizing: true,
        accessorFn: (row) => row.lyricists,
      });
    }

    // Languages column
    if (this.stableColumns().includes('languages')) {
      defs.push({
        id: 'languages',
        header: 'Language',
        size: 120,
        minSize: 80,
        enableSorting: false,
        enableResizing: true,
        accessorFn: (row) => row.languages ?? [],
      });
    }

    // Release Country column
    if (this.stableColumns().includes('release_country')) {
      defs.push({
        id: 'release_country',
        header: 'Country',
        size: 120,
        minSize: 80,
        enableSorting: false,
        enableResizing: true,
        accessorFn: (row) => row.release_country ?? '',
      });
    }

    // Roles column - for Credits section
    if (this.stableColumns().includes('roles')) {
      defs.push({
        id: 'roles',
        header: 'Roles',
        size: 120,
        minSize: 80,
        enableSorting: false,
        enableResizing: true,
        accessorFn: (row) => this.getRolesForSong(row),
      });
    }

    return defs;
  }

  // Table reference - will be set in constructor
  table!: ReturnType<typeof createAngularTable<Song>>;

  // Expose rows as a computed for template use
  rows = computed(() => this.table.getRowModel().rows);
  headerGroups = computed(() => this.table.getHeaderGroups());
  allLeafColumns = computed(() => this.table.getAllLeafColumns());
  protected playlists = computed<PlaylistSummary[]>(() => this.playlistsService.playlists());
  protected playlistsLoading = computed(() => this.playlistsService.playlistsLoading());
  protected filteredPlaylists = computed(() => {
    const filter = this.playlistFilter().trim().toLowerCase();
    const playlists = this.playlists();
    if (!filter) {
      return playlists;
    }

    return playlists.filter((playlist) => playlist.name.toLowerCase().includes(filter));
  });

  private createTable(): ReturnType<typeof createAngularTable<Song>> {
    return createAngularTable<Song>(() => ({
      data: this.songs(),
      columns: this.columnDefs(),
      getCoreRowModel: getCoreRowModel(),
      getSortedRowModel: getSortedRowModel(),
      state: {
        sorting: this.sorting(),
        columnSizing: this.columnSizing(),
        columnVisibility: this.columnVisibility(),
        columnOrder: this.columnOrder(),
      },
      onSortingChange: (updater) => {
        const current = this.sorting();
        const next =
          typeof updater === 'function'
            ? (updater as (value: SortingState) => SortingState)(current)
            : updater;
        this.sorting.set(next);
      },
      onColumnSizingChange: (updater) => {
        const current = this.columnSizing();
        const next =
          typeof updater === 'function'
            ? (updater as (value: ColumnSizingState) => ColumnSizingState)(current)
            : updater;
        this.columnSizing.set(next);
      },
      onColumnVisibilityChange: (updater) => {
        const current = this.columnVisibility();

        const next =
          typeof updater === 'function'
            ? (updater as (value: VisibilityState) => VisibilityState)(current)
            : updater;

        // Merge with current to ensure we don't lose any columns
        const merged = { ...current, ...next };
        this.columnVisibility.set(merged);
      },
      onColumnOrderChange: (updater) => {
        const current = this.columnOrder();
        const next =
          typeof updater === 'function'
            ? (updater as (value: ColumnOrderState) => ColumnOrderState)(current)
            : updater;
        this.columnOrder.set(next);
      },
      initialState: {
        columnOrder: this.preferredColumnOrder(),
      },
      enableMultiSort: !this.disableSorting(),
      enableSorting: !this.disableSorting(),
      enableColumnResizing: true,
      enableColumnOrdering: true,
      columnResizeMode: 'onChange',
    }));
  }

  private areColumnsEqual(a: TracklistColumn[], b: TracklistColumn[]): boolean {
    if (a === b) return true;
    if (!a || !b) return false;
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }

  // Helper methods
  getSongAlbumArtworkUrl(albumId: number): string {
    return `http://localhost:8080/api/album-artwork/${albumId}`;
  }

  onArtworkError(albumId: number): void {
    this.failedArtwork.update(set => {
      const next = new Set(set);
      next.add(albumId);
      return next;
    });
  }

  hasAlbumArtworkFailed(albumId: number): boolean {
    return this.failedArtwork().has(albumId);
  }

  formatDuration(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  getFileFormat(path: string): string {
    if (!path) return 'Unknown';
    const ext = path.split('.').pop()?.toUpperCase();
    return ext || 'Unknown';
  }

  navigateToArtist(artistName: string, event: Event): void {
    event.stopPropagation();
    this.router.navigate(['/artist', artistName]);
  }

  navigateToAlbum(albumID: number | undefined, event?: Event) {
    if (!albumID) return;
    if (event) {
      event.stopPropagation();
    }
    this.router.navigate(['/album', encodeURIComponent(albumID)]);
  }

  navigateToLanguage(language: string, event: Event): void {
    event.stopPropagation();
    this.router.navigate(['/language', language]);
  }

  isCurrentSong(song: Song): boolean {
    const current = this.audio.currentSong();
    return current?.id === song.id;
  }

  onRowClick(song: Song): void {
    this.songClick.emit(song);
  }

  onDrop(event: CdkDragDrop<Song[]>): void {
    this.dragDrop.emit(event);
  }

  onRowDoubleClick(song: Song): void {
    this.songDoubleClick.emit(song);
  }

  onPlayButtonClick(song: Song, event: Event): void {
    event.stopPropagation();
    this.songDoubleClick.emit(song);
  }

  toggleRowMenu(song: Song, event: Event): void {
    event.stopPropagation();
    const nextSongId = this.rowMenuSongId() === song.id ? null : song.id;
    this.rowMenuSongId.set(nextSongId);
  }

  closeRowMenu(): void {
    this.rowMenuSongId.set(null);
  }

  isRowMenuOpen(song: Song): boolean {
    return this.rowMenuSongId() === song.id;
  }

  openAddToPlaylistModal(song: Song, event: Event): void {
    event.stopPropagation();
    this.rowMenuSongId.set(null);
    this.playlistFilter.set('');
    this.playlistModalSong.set(song);
    void this.playlistsService.ensurePlaylistsLoaded();
  }

  closeAddToPlaylistModal(): void {
    this.playlistModalSong.set(null);
    this.playlistFilter.set('');
  }

  onPlaylistFilterChange(value: string): void {
    this.playlistFilter.set(value);
  }

  async addSongToPlaylist(song: Song, playlistId: number, event?: Event): Promise<void> {
    event?.stopPropagation();
    this.playlistActionLoading.set(playlistId);

    try {
      await this.playlistsService.addSongs(playlistId, [song.id]);
      this.closeAddToPlaylistModal();
    } catch (error) {
      console.error('Failed to add song to playlist', error);
    } finally {
      this.playlistActionLoading.set(null);
    }
  }

  hasArtworkFailed(key: string): boolean {
    return this.failedPlaylistArtwork().has(key);
  }

  onPlaylistArtworkError(url: string): void {
    this.failedPlaylistArtwork.update(set => {
      const next = new Set(set);
      next.add(url);
      return next;
    });
  }

  getPlaylistArtworkUrl(playlist: PlaylistSummary): string {
    if (playlist.has_custom_cover) {
      return `http://localhost:8080/api/playlists/${playlist.id}/cover`;
    }

    const albumId = playlist.cover_album_ids?.[0];
    if (!albumId) {
      return '';
    }

    return this.getSongAlbumArtworkUrl(albumId);
  }

  // Column menu helpers
  toggleColumnVisibility(columnId: string): void {
    const targetColumn = columnId as TracklistColumn;
    const selectedColumns = this.selectedColumns();
    const nextSelectedColumns = this.stableColumns().filter((column) => {
      if (column === targetColumn) {
        return !selectedColumns.includes(column);
      }

      return selectedColumns.includes(column);
    });

    if (this.visibleColumns() !== null) {
      this.columnsChange.emit(nextSelectedColumns);
      return;
    }

    this.internalVisibleColumns.set(nextSelectedColumns);
    this.columnsChange.emit(nextSelectedColumns);
  }

  getAvailableColumns() {
    return this.table
      .getAllLeafColumns()
      .filter((col) =>
        [
          'producers',
          'engineers',
          'composers',
          'lyricists',
          'roles',
          'format',
          'album',
          'cover',
          'duration',
          'languages',
          'release_country',
        ].includes(col.id),
      );
  }

  resetColumnSizing(): void {
    this.columnSizing.set({});
  }

  private getPreferredColumnOrder(): ColumnOrderState {
    const columns = this.stableColumns();
    const order: ColumnOrderState = [];

    if (this.showTrackNumber()) {
      order.push('trackNumber');
    }

    if (columns.includes('cover')) order.push('cover');

    order.push('title');
    if (columns.includes('album')) order.push('album');
    if (columns.includes('format')) order.push('format');
    if (columns.includes('languages')) order.push('languages');
    if (columns.includes('release_country')) order.push('release_country');
    if (columns.includes('producers')) order.push('producers');
    if (columns.includes('engineers')) order.push('engineers');
    if (columns.includes('composers')) order.push('composers');
    if (columns.includes('lyricists')) order.push('lyricists');
    if (columns.includes('roles')) order.push('roles');
    if (columns.includes('duration')) order.push('duration');

    return order;
  }

  isRoleColumn(columnId: string): boolean {
    return ['producers', 'engineers', 'composers', 'lyricists', 'roles'].includes(columnId);
  }

  hasRoleData(columnId: 'producers' | 'engineers' | 'composers' | 'lyricists'): boolean {
    return this.hasRoleDataComputed()[columnId];
  }

  /**
   * Gets roles for a song from credit entries
   */
  getRolesForSong(song: Song): string[] {
    const entries = this.creditEntries();
    if (!entries || entries.length === 0) return [];

    const entry = entries.find((e) => e.song.id === song.id);
    return entry?.roles || [];
  }

  /**
   * Gets the DaisyUI badge class for a role tag
   */
  getRoleBadgeClass(role: string): string {
    const baseClass = 'badge badge-xs';
    switch (role.toLowerCase()) {
      case 'producer':
        return `${baseClass} badge-primary`;
      case 'composer':
        return `${baseClass} badge-secondary`;
      case 'lyricist':
        return `${baseClass} badge-accent`;
      case 'engineer':
        return `${baseClass} badge-neutral`;
      case 'featured':
        return `${baseClass} badge-ghost`;
      default:
        return `${baseClass} badge-ghost`;
    }
  }

  /**
   * Format role for display (capitalize first letter)
   */
  formatRole(role: string): string {
    return role.charAt(0).toUpperCase() + role.slice(1);
  }
}
