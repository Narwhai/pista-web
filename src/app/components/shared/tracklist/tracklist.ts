import {
  Component,
  inject,
  computed,
  signal,
  effect,
  untracked,
  input,
  output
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
import { Song } from '../../../_shared/models/song';
import { AudioService } from '../../../services/audio';
import { SongTitleComponent } from '../song-title/song-title';
import { FormsModule } from '@angular/forms';

import { CreditEntry } from '../../../_shared/models/song';

export type TracklistColumn = 'cover' | 'album' | 'artist' | 'duration' | 'format' | 'producers' | 'engineers' | 'composers' | 'lyricists' | 'roles';

@Component({
  selector: 'app-tracklist',
  standalone: true,
  imports: [SongTitleComponent, FormsModule],
  templateUrl: './tracklist.html',
  styleUrl: './tracklist.css'
})
export class TracklistComponent {
  songs = input<Song[]>([]);
  creditEntries = input<CreditEntry[]>([]);
  columns = input<TracklistColumn[]>(['cover', 'duration', 'format', 'producers', 'engineers', 'composers', 'lyricists']);
  showHeader = input(true);
  showTrackNumber = input(true);

  readonly songClick = output<Song>();
  readonly songDoubleClick = output<Song>();

  audio = inject(AudioService);
  private router = inject(Router);

  // TanStack Table State
  sorting = signal<SortingState>([]);
  columnSizing = signal<ColumnSizingState>({});
  columnVisibility = signal<VisibilityState>(this.getInitialColumnVisibility());
  columnOrder = signal<ColumnOrderState>([]);
  showColumnMenu = signal(false);

  private stableColumns = computed(() => this.columns(), {
    equal: (a, b) => this.areColumnsEqual(a, b),
  });

  private columnDefs = computed(() => this.buildColumnDefs());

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
    visibility['producers'] = columns.includes('producers') ? undefined as any : false;
    visibility['engineers'] = columns.includes('engineers') ? undefined as any : false;
    visibility['composers'] = columns.includes('composers') ? undefined as any : false;
    visibility['lyricists'] = columns.includes('lyricists') ? undefined as any : false;

    return visibility;
  }

  toggleColumnMenu(event: Event): void {
    event.stopPropagation();
    this.showColumnMenu.set(!this.showColumnMenu());
  }

  onContainerClick(event: Event): void {
    // Close column menu when clicking outside
    if (this.showColumnMenu()) {
      this.showColumnMenu.set(false);
    }
  }

  // Track which columns have data (for auto-show/hide)
  hasRoleDataComputed = computed(() => {
    const songs = this.songs();
    return {
      producers: songs.some(song => song.producers && song.producers.length > 0),
      engineers: songs.some(song => song.engineers && song.engineers.length > 0),
      composers: songs.some(song => song.composers && song.composers.length > 0),
      lyricists: songs.some(song => song.lyricists && song.lyricists.length > 0),
    };
  });

  // Initialize role column visibility based on data presence
  // This runs when songs change and role columns need auto-detection
  constructor() {
    // Create the table once
    this.table = this.createTable();

    const debugState = computed(() => ({
      count: this.songs().length,
      columns: this.stableColumns().join('|'),
      showHeader: this.showHeader(),
      showTrackNumber: this.showTrackNumber(),
    }), {
      equal: (a, b) => (
        a.count === b.count &&
        a.columns === b.columns &&
        a.showHeader === b.showHeader &&
        a.showTrackNumber === b.showTrackNumber
      ),
    });

    effect(() => {
      const state = debugState();
      // console.log('[tracklist] input songs', {
      //   count: state.count,
      //   columns: state.columns.split('|').filter(Boolean),
      //   showHeader: state.showHeader,
      //   showTrackNumber: state.showTrackNumber,
      // });
    });

    effect(() => {
      const columns = this.stableColumns();
      const showTrackNumber = this.showTrackNumber();

      this.columnVisibility.update(prev => ({
        ...prev,
        trackNumber: showTrackNumber,
        title: true,
        cover: columns.includes('cover'),
        album: columns.includes('album'),
        duration: columns.includes('duration'),
        format: columns.includes('format'),
      }));
    });

    effect(() => {
      const roleData = this.hasRoleDataComputed();

      // Use untracked to avoid creating a dependency on columnVisibility
      const currentVisibility = untracked(() => this.columnVisibility());

      const updates: VisibilityState = {};

      // Only update role columns that are still undefined (need auto-detection)
      // Auto-show if data exists, auto-hide if no data
      if (currentVisibility['producers'] === undefined && this.stableColumns().includes('producers')) {
        updates['producers'] = roleData.producers;
      }
      if (currentVisibility['engineers'] === undefined && this.stableColumns().includes('engineers')) {
        updates['engineers'] = roleData.engineers;
      }
      if (currentVisibility['composers'] === undefined && this.stableColumns().includes('composers')) {
        updates['composers'] = roleData.composers;
      }
      if (currentVisibility['lyricists'] === undefined && this.stableColumns().includes('lyricists')) {
        updates['lyricists'] = roleData.lyricists;
      }

      // Only update if there are changes
      if (Object.keys(updates).length > 0) {
        this.columnVisibility.update(prev => ({ ...prev, ...updates }));
      }
    });
  }

  // Column Definitions - simple accessor functions
  private buildColumnDefs(): ColumnDef<Song, any>[] {
    const defs: ColumnDef<Song, any>[] = [];

    // Track number column
    if (this.showTrackNumber()) {
      defs.push({
        id: 'trackNumber',
        header: '#',
        size: 40,
        enableSorting: true,
        enableResizing: false,
        accessorFn: (row) => row.track_number,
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
      enableSorting: true,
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
        enableSorting: true,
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
        enableSorting: true,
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
        enableSorting: true,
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
        const next = typeof updater === 'function' ? (updater as Function)(current) : updater;
        this.sorting.set(next);
      },
      onColumnSizingChange: (updater) => {
        const current = this.columnSizing();
        const next = typeof updater === 'function' ? (updater as Function)(current) : updater;
        this.columnSizing.set(next);
      },
      onColumnVisibilityChange: (updater) => {
        const current = this.columnVisibility();

        let next: VisibilityState;

        if (typeof updater === 'function') {
          next = (updater as Function)(current);
        } else {
          next = updater;
        }

        // Merge with current to ensure we don't lose any columns
        const merged = { ...current, ...next };
        this.columnVisibility.set(merged);
      },
      onColumnOrderChange: (updater) => {
        const current = this.columnOrder();
        const next = typeof updater === 'function' ? (updater as Function)(current) : updater;
        this.columnOrder.set(next);
      },
      enableMultiSort: true,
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

  onRowDoubleClick(song: Song): void {
    this.songDoubleClick.emit(song);
  }

  onPlayButtonClick(song: Song, event: Event): void {
    event.stopPropagation();
    this.songDoubleClick.emit(song);
  }

  // Column menu helpers
  toggleColumnVisibility(columnId: string): void {
    this.columnVisibility.update(prev => ({
      ...prev,
      [columnId]: !prev[columnId],
    }));
  }

  getAvailableColumns() {
    return this.table.getAllLeafColumns().filter(col =>
      ['producers', 'engineers', 'composers', 'lyricists', 'format', 'album', 'cover', 'duration'].includes(col.id)
    );
  }

  resetColumnSizing(): void {
    this.columnSizing.set({});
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
    
    const entry = entries.find(e => e.song.id === song.id);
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
