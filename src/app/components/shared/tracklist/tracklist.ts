import {
  Component,
  inject,
  computed,
  signal,
  effect,
  untracked,
  input,
  output,
} from '@angular/core';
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
  | 'roles';

@Component({
  selector: 'app-tracklist',
  standalone: true,
  imports: [SongTitleComponent, FormsModule, LucideAngularModule, DragDropModule],
  templateUrl: './tracklist.html',
  styleUrl: './tracklist.css',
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
  columnVisibility = signal<VisibilityState>(this.getInitialColumnVisibility());
  columnOrder = signal<ColumnOrderState>([]);
  columnMenuOpen = signal(false);
  rowMenuSongId = signal<number | null>(null);
  playlistActionLoading = signal<number | null>(null);
  playlistModalSong = signal<Song | null>(null);
  playlistFilter = signal('');

  private stableColumns = computed(() => this.columns(), {
    equal: (a, b) => this.areColumnsEqual(a, b),
  });

  private columnDefs = computed(() => this.buildColumnDefs());
  private preferredColumnOrder = computed(() => this.getPreferredColumnOrder());

  // Get initial visibility state for all columns
  private getInitialColumnVisibility(): VisibilityState {
    const visibility: VisibilityState = {};

    // Always include trackNumber if enabled
    visibility['trackNumber'] = this.showTrackNumber();

    // Always include title (it's always in the table)
    visibility['title'] = true;

    // Include optional columns only if they're in the columns input
    const columns = this.columns();
    visibility['cover'] = columns.includes('cover');
    visibility['album'] = columns.includes('album');
    visibility['duration'] = columns.includes('duration');
    visibility['format'] = columns.includes('format');
    visibility['producers'] = columns.includes('producers') ? true : false;
    visibility['engineers'] = columns.includes('engineers') ? true : false;
    visibility['composers'] = columns.includes('composers') ? true : false;
    visibility['lyricists'] = columns.includes('lyricists') ? true : false;

    return visibility;
  }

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
  });

  // Initialize role column visibility based on data presence
  // This runs when songs change and role columns need auto-detection
  constructor() {
    // Create the table once
    this.table = this.createTable();

    void this.playlistsService.refreshPlaylists();

    effect(() => {
      const columns = this.stableColumns();
      const showTrackNumber = this.showTrackNumber();
      const roleData = this.hasRoleDataComputed();

      this.columnVisibility.update((prev) => ({
        ...prev,
        trackNumber: showTrackNumber,
        title: true,
        cover: columns.includes('cover'),
        album: columns.includes('album'),
        duration: columns.includes('duration'),
        format: columns.includes('format'),
        producers: columns.includes('producers') ? roleData.producers : false,
        engineers: columns.includes('engineers') ? roleData.engineers : false,
        composers: columns.includes('composers') ? roleData.composers : false,
        lyricists: columns.includes('lyricists') ? roleData.lyricists : false,
      }));

      this.columnOrder.set(this.preferredColumnOrder());
    });

    effect(() => {
      const visibleColumns = this.getVisibleColumnsForConfig();
      if (!visibleColumns) {
        return;
      }

      this.columnVisibility.update((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((key) => {
          if (key !== 'trackNumber' && key !== 'title') {
            next[key] = false;
          }
        });
        visibleColumns.forEach((column) => {
          next[column] = true;
        });
        return next;
      });
    });

    effect(() => {
      const roleData = this.hasRoleDataComputed();

      // Use untracked to avoid creating a dependency on columnVisibility
      const currentVisibility = untracked(() => this.columnVisibility());

      const updates: VisibilityState = {};

      // Only update role columns that are still undefined (need auto-detection)
      // Auto-show if data exists, auto-hide if no data
      if (
        currentVisibility['producers'] === undefined &&
        this.stableColumns().includes('producers')
      ) {
        updates['producers'] = roleData.producers;
      }
      if (
        currentVisibility['engineers'] === undefined &&
        this.stableColumns().includes('engineers')
      ) {
        updates['engineers'] = roleData.engineers;
      }
      if (
        currentVisibility['composers'] === undefined &&
        this.stableColumns().includes('composers')
      ) {
        updates['composers'] = roleData.composers;
      }
      if (
        currentVisibility['lyricists'] === undefined &&
        this.stableColumns().includes('lyricists')
      ) {
        updates['lyricists'] = roleData.lyricists;
      }

      // Only update if there are changes
      if (Object.keys(updates).length > 0) {
        this.columnVisibility.update((prev) => ({ ...prev, ...updates }));
      }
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
        size: 70,
        minSize: 60,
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
      await this.playlistsService.refreshPlaylists();
      this.closeAddToPlaylistModal();
    } catch (error) {
      console.error('Failed to add song to playlist', error);
    } finally {
      this.playlistActionLoading.set(null);
    }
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
    this.columnVisibility.update((prev) => {
      const current = prev[columnId] ?? true;
      const next = {
        ...prev,
        [columnId]: !current,
      };

      const selected = this.mapVisibilityToColumns(next);
      if (selected.length > 0) {
        this.columnsChange.emit(selected);
      }

      return next;
    });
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
          'format',
          'album',
          'cover',
          'duration',
        ].includes(col.id),
      );
  }

  resetColumnSizing(): void {
    this.columnSizing.set({});
  }

  private getVisibleColumnsForConfig(): TracklistColumn[] | null {
    const visible = this.visibleColumns();
    if (visible && visible.length > 0) {
      return visible;
    }

    if (this.showColumnMenu()) {
      return this.columns();
    }

    return null;
  }

  private mapVisibilityToColumns(visibility: VisibilityState): TracklistColumn[] {
    const available = this.getAvailableColumns().map((column) => column.id) as TracklistColumn[];
    return available.filter((column) => visibility[column] !== false);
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
