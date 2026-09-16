import { formatSongDuration, knownDuration } from '../../../services/time-utils';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  computed,
  signal,
  effect,
  input,
  output,
  afterNextRender,
  DestroyRef,
  ElementRef,
  viewChild,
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
import { CdkDragDrop, DragDropModule, type DragStartDelay } from '@angular/cdk/drag-drop';
import { Song } from '../../../_shared/models/song';
import { Artist } from '../../../_shared/models/artist';
import { AudioService } from '../../../services/audio';
import { formatArtistNames } from '../../../services/artist-utils';
import { BpmService } from '../../../services/bpm';
import { BreakpointService } from '../../../services/breakpoint';
import { PlaylistsService } from '../../../services/playlists';
import { SongTitleComponent } from '../song-title/song-title';
import { SongQueueActionsComponent } from '../song-queue-actions/song-queue-actions';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';

import { CreditEntry } from '../../../_shared/models/song';
import { PlaylistSummary } from '../../../_shared/models/playlist';
import { albumArtworkUrl, playlistCoverUrl, ARTWORK_SIZE } from '../../../services/artwork-url';

export type TracklistColumn =
  | 'cover'
  | 'album'
  | 'artist'
  | 'duration'
  | 'format'
  | 'bpm'
  | 'play_count'
  | 'producers'
  | 'engineers'
  | 'composers'
  | 'lyricists'
  | 'languages'
  | 'release_country'
  | 'roles';

/**
 * Auto-hide priority: lower number = hidden first when space is tight.
 * Columns not listed here (trackNumber, title, duration) are never auto-hidden.
 */
const AUTO_HIDE_PRIORITY: Record<string, number> = {
  format: 1,
  languages: 2,
  release_country: 3,
  engineers: 4,
  composers: 5,
  lyricists: 6,
  producers: 7,
  bpm: 8,
  play_count: 8,
  roles: 9,
  artist: 10,
  album: 10,
  cover: 11,
};

/** Minimum comfortable width (px) per column for auto-hide calculations. */
const COLUMN_COMFORTABLE_WIDTHS: Record<string, number> = {
  trackNumber: 40,
  cover: 50,
  title: 160,
  artist: 110,
  album: 110,
  duration: 90,
  format: 65,
  bpm: 80,
  play_count: 72,
  languages: 75,
  release_country: 75,
  producers: 110,
  engineers: 110,
  composers: 110,
  lyricists: 110,
  roles: 90,
};

/** Fixed-width columns: these don't scale with content. */
const FIXED_COLUMN_SIZES: Record<string, number> = {
  trackNumber: 40,
  cover: 50,
  format: 65,
  bpm: 84,
  play_count: 72,
  languages: 80,
  release_country: 75,
  duration: 100,
};

/** Minimum pixel width for flexible (content-measured) columns. */
const FLEX_MIN_SIZES: Record<string, number> = {
  title: 150,
  artist: 100,
  album: 100,
  producers: 80,
  engineers: 80,
  composers: 80,
  lyricists: 80,
  roles: 80,
};

/** Approximate px per character at ~13-14px font size. */
const CHAR_WIDTH_PX = 7;
/** Total horizontal padding inside a cell (px). */
const CELL_PADDING_PX = 20;
/** Maximum ideal width (px) for any single flexible column. */
const MAX_IDEAL_WIDTH = 500;

@Component({
  selector: 'app-tracklist',
  standalone: true,
  imports: [
    SongTitleComponent,
    SongQueueActionsComponent,
    FormsModule,
    LucideAngularModule,
    DragDropModule,
  ],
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

  /** Whether mobile row menus offer navigation back to each row's album. */
  readonly showMobileAlbumAction = input.required<boolean>();

  readonly songClick = output<Song>();
  readonly songDoubleClick = output<Song>();
  readonly columnsChange = output<TracklistColumn[]>();
  readonly dragDrop = output<CdkDragDrop<Song[]>>();

  audio = inject(AudioService);
  protected readonly breakpoint = inject(BreakpointService);
  private router = inject(Router);
  private bpmService = inject(BpmService);
  private playlistsService = inject(PlaylistsService);
  private destroyRef = inject(DestroyRef);

  // Template reference for ResizeObserver
  private tableContainer = viewChild<ElementRef<HTMLElement>>('tableContainer');

  // TanStack Table State
  sorting = signal<SortingState>([]);
  columnSizing = signal<ColumnSizingState>({});
  columnVisibility = signal<VisibilityState>({});
  columnOrder = signal<ColumnOrderState>([]);
  columnMenuOpen = signal(false);
  rowMenuSongId = signal<number | null>(null);
  rowMenuPosition = signal<{ top: number; left: number; openUpward: boolean } | null>(null);
  /** The song whose row menu is currently open. */
  rowMenuSong = computed<Song | null>(() => {
    const id = this.rowMenuSongId();
    if (id === null) return null;
    return this.songs().find((s) => s.id === id) ?? null;
  });
  bpmAnalyzeLoadingSongId = signal<number | null>(null);
  playlistActionLoading = signal<number | null>(null);
  playlistModalSong = signal<Song | null>(null);
  newPlaylistName = signal('');
  newPlaylistLoading = signal(false);
  toastMessage = signal<string | null>(null);
  toastType = signal<'success' | 'error'>('error');
  private toastTimeout: ReturnType<typeof setTimeout> | null = null;
  bpmModalSong = signal<Song | null>(null);
  bpmInputValue = signal('');
  bpmSaveLoading = signal(false);
  bpmErrorMessage = signal<string | null>(null);
  tapTimestamps = signal<number[]>([]);
  playlistFilter = signal('');
  failedArtwork = signal<Set<number>>(new Set());
  failedPlaylistArtwork = signal<Set<string>>(new Set());
  private internalVisibleColumns = signal<TracklistColumn[] | null>(null);

  /** Exposed for the mobile row template. */
  protected readonly formatArtistNames = formatArtistNames;

  /**
   * Press-and-hold delay before a drag starts on touch devices, so vertical
   * scrolling and single taps on mobile rows keep working. Mouse drags
   * (desktop) stay immediate.
   */
  protected readonly touchDragStartDelay: DragStartDelay = { touch: 250, mouse: 0 };

  // Track Info modal state
  trackInfoModalSong = signal<Song | null>(null);

  // Responsive container width (raw from ResizeObserver)
  private containerWidthRaw = signal(1200);

  /** Quantized container width (20px steps) to avoid excessive recomputation. */
  private containerWidth = computed(() => Math.round(this.containerWidthRaw() / 20) * 20);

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

  // Track which columns have data (for auto-show/hide)
  hasRoleDataComputed = computed(
    () => {
      const songs = this.songs();
      return {
        producers: songs.some((song) => song.producers && song.producers.length > 0),
        engineers: songs.some((song) => song.engineers && song.engineers.length > 0),
        composers: songs.some((song) => song.composers && song.composers.length > 0),
        lyricists: songs.some((song) => song.lyricists && song.lyricists.length > 0),
      };
    },
    {
      equal: (a, b) =>
        a.producers === b.producers &&
        a.engineers === b.engineers &&
        a.composers === b.composers &&
        a.lyricists === b.lyricists,
    },
  );

  // ─── Content measurement ────────────────────────────────────────────

  /**
   * Measures the ideal pixel width for each flexible column based on
   * the longest content string across all songs. Uses character count
   * heuristic (no DOM measurement).
   */
  private contentWidths = computed(() => {
    const songs = this.songs();
    if (songs.length === 0) {
      return {
        title: 200,
        album: 150,
        producers: 120,
        engineers: 120,
        composers: 200,
        lyricists: 200,
      };
    }

    const maxTextWidth = (texts: string[]): number => {
      if (texts.length === 0) return 0;
      let max = 0;
      for (const t of texts) {
        if (t.length > max) max = t.length;
      }
      return Math.min(max * CHAR_WIDTH_PX + CELL_PADDING_PX, MAX_IDEAL_WIDTH);
    };

    const artistListWidth = (getArtists: (s: Song) => Artist[] | undefined): number => {
      const texts: string[] = [];
      for (const s of songs) {
        const artists = getArtists(s);
        if (!artists || artists.length === 0) {
          texts.push('');
        } else {
          texts.push(artists.map((a) => a.name).join(', '));
        }
      }
      return maxTextWidth(texts);
    };

    return {
      title: maxTextWidth(
        songs.map((s) => {
          const feat = s.featured_artists?.filter(
            (a) => !s.primary_artists?.some((p) => p.id === a.id),
          );
          const featSuffix =
            feat && feat.length > 0 ? ` (feat. ${feat.map((a) => a.name).join(', ')})` : '';
          return s.title + featSuffix;
        }),
      ),
      artist: maxTextWidth(
        songs.map((s) => s.primary_artists?.map((a) => a.name).join(', ') ?? ''),
      ),
      album: maxTextWidth(songs.map((s) => s.album || '')),
      producers: artistListWidth((s) => s.producers),
      engineers: artistListWidth((s) => s.engineers),
      composers: artistListWidth((s) => s.composers),
      lyricists: artistListWidth((s) => s.lyricists),
    };
  });

  // ─── Responsive auto-hide ──────────────────────────────────────────

  /**
   * Determines which columns should be auto-hidden based on container width.
   * Hides lowest-priority columns first until the remaining columns fit
   * comfortably in the available space.
   */
  private autoHiddenColumns = computed(() => {
    const containerWidth = this.containerWidth();
    if (containerWidth <= 0) return new Set<string>();

    const selectedCols = this.selectedColumns();
    const columns = this.stableColumns();
    const roleData = this.hasRoleDataComputed();

    // Build set of columns the user wants visible (before auto-hide)
    const userVisible = new Set<string>();
    if (this.showTrackNumber()) userVisible.add('trackNumber');
    userVisible.add('title');

    for (const col of selectedCols) {
      if (!columns.includes(col)) continue;
      if (col === 'producers' && !roleData.producers) continue;
      if (col === 'engineers' && !roleData.engineers) continue;
      if (col === 'composers' && !roleData.composers) continue;
      if (col === 'lyricists' && !roleData.lyricists) continue;
      userVisible.add(col);
    }

    // Calculate total comfortable width needed
    let totalNeeded = 0;
    for (const col of userVisible) {
      totalNeeded += COLUMN_COMFORTABLE_WIDTHS[col] ?? 80;
    }

    // If everything fits, no auto-hiding needed
    if (totalNeeded <= containerWidth) return new Set<string>();

    // Sort hideable columns by priority (lowest number = hide first)
    const hideableColumns = [...userVisible]
      .filter((col) => AUTO_HIDE_PRIORITY[col] !== undefined)
      .sort((a, b) => (AUTO_HIDE_PRIORITY[a] ?? 99) - (AUTO_HIDE_PRIORITY[b] ?? 99));

    const hidden = new Set<string>();
    for (const col of hideableColumns) {
      hidden.add(col);
      totalNeeded -= COLUMN_COMFORTABLE_WIDTHS[col] ?? 80;
      if (totalNeeded <= containerWidth) break;
    }

    return hidden;
  });

  /** Whether any columns are currently auto-hidden due to space constraints. */
  columnsAutoHidden = computed(() => this.autoHiddenColumns().size > 0);

  private effectiveColumnVisibility = computed<VisibilityState>(() => {
    const columns = this.stableColumns();
    const selectedColumns = this.selectedColumns();
    const roleData = this.hasRoleDataComputed();
    const autoHidden = this.autoHiddenColumns();

    const isUserSelected = (col: string): boolean =>
      columns.includes(col as TracklistColumn) && selectedColumns.includes(col as TracklistColumn);

    const isVisible = (col: string, extraCheck: boolean = true): boolean => {
      if (autoHidden.has(col)) return false;
      return isUserSelected(col) && extraCheck;
    };

    return {
      trackNumber: this.showTrackNumber() && !autoHidden.has('trackNumber'),
      title: true,
      cover: isVisible('cover'),
      artist: isVisible('artist'),
      album: isVisible('album'),
      duration: isVisible('duration'),
      format: isVisible('format'),
      bpm: isVisible('bpm'),
      play_count: isVisible('play_count'),
      roles: isVisible('roles'),
      languages: isVisible('languages'),
      release_country: isVisible('release_country'),
      producers: isVisible('producers', roleData.producers),
      engineers: isVisible('engineers', roleData.engineers),
      composers: isVisible('composers', roleData.composers),
      lyricists: isVisible('lyricists', roleData.lyricists),
    };
  });

  // ─── Dynamic column sizing ─────────────────────────────────────────

  /**
   * Computes proportional sizes for flexible columns based on content
   * measurement and available container width. Fixed columns keep their
   * static sizes. Flexible columns share remaining space proportionally
   * to their ideal (content-measured) width.
   */
  private computedFlexSizes = computed(() => {
    const containerWidth = this.containerWidth();
    const content = this.contentWidths();
    const visibility = this.effectiveColumnVisibility();

    // Sum fixed column space used by visible fixed columns
    let fixedTotal = 0;
    for (const [id, size] of Object.entries(FIXED_COLUMN_SIZES)) {
      if (visibility[id as keyof VisibilityState]) fixedTotal += size;
    }

    // Reserve a safety margin to prevent sub-pixel overflow
    const remainingWidth = Math.max(200, containerWidth - fixedTotal - 8);

    // Collect visible flexible columns with their ideal widths
    const flexCols: [string, number][] = [];
    const flexIds = [
      'title',
      'artist',
      'album',
      'producers',
      'engineers',
      'composers',
      'lyricists',
      'roles',
    ];

    for (const id of flexIds) {
      if (!visibility[id as keyof VisibilityState]) continue;
      const idealWidth = id === 'roles' ? 100 : (content[id as keyof typeof content] ?? 120);
      flexCols.push([id, Math.max(idealWidth, FLEX_MIN_SIZES[id] ?? 80)]);
    }

    if (flexCols.length === 0) return {};

    const totalIdeal = flexCols.reduce((sum, [, ideal]) => sum + ideal, 0);

    // First pass: compute proportional sizes (floor to avoid overflow)
    const sizes: Record<string, number> = {};
    let totalAssigned = 0;
    for (let i = 0; i < flexCols.length; i++) {
      const [id, ideal] = flexCols[i];
      const proportion = totalIdeal > 0 ? ideal / totalIdeal : 1 / flexCols.length;
      const size = Math.max(FLEX_MIN_SIZES[id] ?? 80, Math.floor(proportion * remainingWidth));
      sizes[id] = size;
      totalAssigned += size;
    }

    // Second pass: if total exceeds remaining width, shrink the largest
    // columns first until the total fits
    if (totalAssigned > remainingWidth) {
      let overshoot = totalAssigned - remainingWidth;
      // Sort column ids by size descending for shrink candidates
      const sortedIds = Object.keys(sizes).sort((a, b) => sizes[b] - sizes[a]);
      for (const id of sortedIds) {
        if (overshoot <= 0) break;
        const minSize = FLEX_MIN_SIZES[id] ?? 80;
        const shrinkable = sizes[id] - minSize;
        if (shrinkable <= 0) continue;
        const reduction = Math.min(shrinkable, overshoot);
        sizes[id] -= reduction;
        overshoot -= reduction;
      }
    }

    return sizes;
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

  constructor() {
    // Create the table once
    this.table = this.createTable();

    effect(() => {
      this.columnVisibility.set(this.effectiveColumnVisibility());
      this.columnOrder.set(this.preferredColumnOrder());
    });

    // Set up ResizeObserver after the view renders
    afterNextRender(() => {
      const el = this.tableContainer()?.nativeElement;
      if (!el) return;

      // Initial measurement
      if (el.clientWidth > 0) {
        this.containerWidthRaw.set(el.clientWidth);
      }

      const observer = new ResizeObserver((entries) => {
        const width = entries[0]?.contentRect.width ?? 0;
        if (width > 0) {
          this.containerWidthRaw.set(width);
        }
      });
      observer.observe(el);

      this.destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  // Column Definitions - uses dynamic sizing from content measurement
  private buildColumnDefs(): ColumnDef<Song, unknown>[] {
    const defs: ColumnDef<Song, unknown>[] = [];
    const flexSizes = this.computedFlexSizes();

    // Track number column
    if (this.showTrackNumber()) {
      defs.push({
        id: 'trackNumber',
        header: '#',
        size: FIXED_COLUMN_SIZES['trackNumber'],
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
        size: FIXED_COLUMN_SIZES['cover'],
        enableSorting: false,
        enableResizing: true,
        accessorFn: (row) => row.album_id,
      });
    }

    // Title column — flexible
    defs.push({
      id: 'title',
      header: 'Title',
      size: flexSizes['title'] ?? 250,
      minSize: FLEX_MIN_SIZES['title'],
      enableSorting: !this.disableSorting(),
      enableResizing: true,
      accessorFn: (row) => row.title,
    });

    // Artist column — flexible
    if (this.stableColumns().includes('artist')) {
      defs.push({
        id: 'artist',
        header: 'Artist',
        size: flexSizes['artist'] ?? 150,
        minSize: FLEX_MIN_SIZES['artist'],
        enableSorting: !this.disableSorting(),
        enableResizing: true,
        accessorFn: (row) => row.primary_artists?.map((a) => a.name).join(', ') ?? '',
      });
    }

    // Album column — flexible
    if (this.stableColumns().includes('album')) {
      defs.push({
        id: 'album',
        header: 'Album',
        size: flexSizes['album'] ?? 200,
        minSize: FLEX_MIN_SIZES['album'],
        enableSorting: !this.disableSorting(),
        enableResizing: true,
        accessorFn: (row) => row.album,
      });
    }

    // Duration column — fixed
    if (this.stableColumns().includes('duration')) {
      defs.push({
        id: 'duration',
        header: 'Length',
        size: FIXED_COLUMN_SIZES['duration'],
        enableSorting: !this.disableSorting(),
        enableResizing: true,
        accessorFn: (row) => knownDuration(row.duration) ?? undefined,
        sortingFn: 'basic',
        sortUndefined: 'last',
        sortDescFirst: false,
      });
    }

    // Format column — fixed
    if (this.stableColumns().includes('format')) {
      defs.push({
        id: 'format',
        header: 'Format',
        size: FIXED_COLUMN_SIZES['format'],
        enableSorting: !this.disableSorting(),
        enableResizing: true,
        accessorFn: (row) => this.getFileFormat(row.path),
      });
    }

    // BPM column — fixed
    if (this.stableColumns().includes('bpm')) {
      defs.push({
        id: 'bpm',
        header: 'BPM',
        size: FIXED_COLUMN_SIZES['bpm'],
        minSize: 72,
        maxSize: 96,
        enableSorting: !this.disableSorting(),
        enableResizing: true,
        accessorFn: (row) => row.bpm ?? null,
        sortingFn: (rowA, rowB) => {
          const a = rowA.original.bpm;
          const b = rowB.original.bpm;
          if (a == null && b == null) return 0;
          if (a == null) return 1;
          if (b == null) return -1;
          return a - b;
        },
      });
    }

    // Play Count column — fixed
    if (this.stableColumns().includes('play_count')) {
      defs.push({
        id: 'play_count',
        header: 'Plays',
        size: FIXED_COLUMN_SIZES['play_count'],
        minSize: 56,
        maxSize: 88,
        enableSorting: !this.disableSorting(),
        enableResizing: true,
        accessorFn: (row) => row.play_count ?? 0,
      });
    }

    // Role columns — flexible, content-measured
    if (this.stableColumns().includes('producers')) {
      defs.push({
        id: 'producers',
        header: 'Producers',
        size: flexSizes['producers'] ?? 150,
        minSize: FLEX_MIN_SIZES['producers'],
        enableSorting: false,
        enableResizing: true,
        accessorFn: (row) => row.producers,
      });
    }

    if (this.stableColumns().includes('engineers')) {
      defs.push({
        id: 'engineers',
        header: 'Engineers',
        size: flexSizes['engineers'] ?? 150,
        minSize: FLEX_MIN_SIZES['engineers'],
        enableSorting: false,
        enableResizing: true,
        accessorFn: (row) => row.engineers,
      });
    }

    if (this.stableColumns().includes('composers')) {
      defs.push({
        id: 'composers',
        header: 'Composers',
        size: flexSizes['composers'] ?? 375,
        minSize: FLEX_MIN_SIZES['composers'],
        enableSorting: false,
        enableResizing: true,
        accessorFn: (row) => row.composers,
      });
    }

    if (this.stableColumns().includes('lyricists')) {
      defs.push({
        id: 'lyricists',
        header: 'Lyricists',
        size: flexSizes['lyricists'] ?? 375,
        minSize: FLEX_MIN_SIZES['lyricists'],
        enableSorting: false,
        enableResizing: true,
        accessorFn: (row) => row.lyricists,
      });
    }

    // Languages column — fixed
    if (this.stableColumns().includes('languages')) {
      defs.push({
        id: 'languages',
        header: 'Language',
        size: FIXED_COLUMN_SIZES['languages'],
        enableSorting: false,
        enableResizing: true,
        accessorFn: (row) => row.languages ?? [],
      });
    }

    // Release Country column — fixed
    if (this.stableColumns().includes('release_country')) {
      defs.push({
        id: 'release_country',
        header: 'Country',
        size: FIXED_COLUMN_SIZES['release_country'],
        enableSorting: false,
        enableResizing: true,
        accessorFn: (row) => row.release_country ?? '',
      });
    }

    // Roles column — flexible
    if (this.stableColumns().includes('roles')) {
      defs.push({
        id: 'roles',
        header: 'Roles',
        size: flexSizes['roles'] ?? 120,
        minSize: FLEX_MIN_SIZES['roles'],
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

  // ─── Helper methods ────────────────────────────────────────────────

  getSongAlbumArtworkUrl(albumId: number): string {
    return albumArtworkUrl(albumId, ARTWORK_SIZE.SMALL);
  }

  onArtworkError(albumId: number): void {
    this.failedArtwork.update((set) => {
      const next = new Set(set);
      next.add(albumId);
      return next;
    });
  }

  hasAlbumArtworkFailed(albumId: number): boolean {
    return this.failedArtwork().has(albumId);
  }

  readonly formatDuration = formatSongDuration;

  formatBpm(bpm: number | undefined): string {
    if (bpm == null) {
      return '—';
    }

    return `${Math.round(bpm)}`;
  }

  formatPlayCount(count: number | undefined): string {
    if (count == null || count === 0) return '—';
    return count.toLocaleString();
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

  /** Navigates from a mobile row menu without also triggering row playback. */
  navigateToAlbumFromRowMenu(song: Song, event: Event): void {
    this.closeRowMenu();
    this.navigateToAlbum(song.album_id, event);
  }

  /** Navigates from a mobile row menu without also triggering row playback. */
  navigateToArtistFromRowMenu(artist: Artist, event: Event): void {
    this.closeRowMenu();
    this.navigateToArtist(artist.name, event);
  }

  navigateToLanguage(language: string, event: Event): void {
    event.stopPropagation();
    this.router.navigate(['/language', language]);
  }

  navigateToLabel(labelName: string, event: Event): void {
    event.stopPropagation();
    this.router.navigate(['/label', labelName]);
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

  /**
   * Single tap on a mobile list row plays the song (the desktop table
   * plays on double-click instead).
   */
  onMobileRowTap(song: Song): void {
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

    if (nextSongId !== null) {
      const button = event.currentTarget;
      if (!(button instanceof HTMLElement)) {
        throw new Error('Song actions must be triggered by an HTML element.');
      }
      const rect = button.getBoundingClientRect();
      const menuWidth = 192; // w-48
      const menuHeight = this.getRowMenuHeight(song);
      const playerBarHeight = 100; // h-25 in player-bar
      const safeBottom = window.innerHeight - playerBarHeight;
      const spaceBelow = safeBottom - rect.bottom;
      const openUpward = spaceBelow < menuHeight && rect.top > menuHeight;
      const top = openUpward ? rect.top - 4 : rect.bottom + 2;
      const left = Math.max(4, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 4));
      this.rowMenuPosition.set({ top, left, openUpward });
    } else {
      this.rowMenuPosition.set(null);
    }
  }

  closeRowMenu(): void {
    this.rowMenuSongId.set(null);
    this.rowMenuPosition.set(null);
  }

  isRowMenuOpen(song: Song): boolean {
    return this.rowMenuSongId() === song.id;
  }

  private getRowMenuHeight(song: Song): number {
    const navigationActionCount = this.breakpoint.isMobile()
      ? (this.showMobileAlbumAction() ? 1 : 0) + song.primary_artists.length
      : 0;
    const actionCount = 4 + navigationActionCount;
    const actionHeight = this.breakpoint.isMobile() ? 44 : 36;

    return actionCount * actionHeight + 16;
  }

  // ─── Track Info modal ──────────────────────────────────────────────

  openTrackInfoModal(song: Song, event: Event): void {
    event.stopPropagation();
    this.rowMenuSongId.set(null);
    this.trackInfoModalSong.set(song);
  }

  closeTrackInfoModal(): void {
    this.trackInfoModalSong.set(null);
  }

  // ─── Tooltip helpers ───────────────────────────────────────────────

  getArtistListTooltip(artists: Artist[] | undefined): string {
    if (!artists || artists.length === 0) return '';
    return artists.map((a) => a.name).join(', ');
  }

  getSongTitleTooltip(song: Song): string {
    let title = song.title;
    const feat = song.featured_artists?.filter(
      (a) => !song.primary_artists?.some((p) => p.id === a.id),
    );
    if (feat && feat.length > 0) {
      title += ` (feat. ${feat.map((a) => a.name).join(', ')})`;
    }
    return title;
  }

  getLanguagesTooltip(languages: string[] | undefined): string {
    if (!languages || languages.length === 0) return '';
    return languages.join(', ');
  }

  // ─── Playlist modals ──────────────────────────────────────────────

  openAddToPlaylistModal(song: Song, event: Event): void {
    event.stopPropagation();
    this.rowMenuSongId.set(null);
    this.playlistFilter.set('');
    this.newPlaylistName.set('');
    this.newPlaylistLoading.set(false);
    this.playlistModalSong.set(song);
    void this.playlistsService.ensurePlaylistsLoaded();
  }

  closeAddToPlaylistModal(): void {
    this.playlistModalSong.set(null);
    this.playlistFilter.set('');
    this.newPlaylistName.set('');
    this.newPlaylistLoading.set(false);
  }

  openBpmModal(song: Song, event: Event): void {
    event.stopPropagation();
    this.rowMenuSongId.set(null);
    this.bpmModalSong.set(song);
    this.bpmInputValue.set(song.bpm == null ? '' : this.formatBpm(song.bpm));
    this.bpmErrorMessage.set(null);
    this.tapTimestamps.set([]);
  }

  closeBpmModal(): void {
    this.bpmModalSong.set(null);
    this.bpmInputValue.set('');
    this.bpmErrorMessage.set(null);
    this.tapTimestamps.set([]);
  }

  onBpmInputChange(value: string): void {
    this.bpmInputValue.set(value);
    this.bpmErrorMessage.set(null);
  }

  resetTapTempo(): void {
    this.tapTimestamps.set([]);
  }

  tapTempo(): void {
    const now = Date.now();
    const recent = this.tapTimestamps().filter((timestamp) => now - timestamp < 5000);
    const next = [...recent, now].slice(-6);
    this.tapTimestamps.set(next);

    if (next.length < 2) {
      return;
    }

    const intervals: number[] = [];
    for (let i = 1; i < next.length; i += 1) {
      intervals.push(next[i] - next[i - 1]);
    }

    const averageInterval =
      intervals.reduce((sum, interval) => sum + interval, 0) / intervals.length;
    if (averageInterval <= 0) {
      return;
    }

    const bpm = 60000 / averageInterval;
    this.bpmInputValue.set(this.formatBpm(bpm));
  }

  async saveBpm(): Promise<void> {
    const song = this.bpmModalSong();
    if (!song) {
      return;
    }

    const rawValue = this.bpmInputValue().trim();
    const bpm = rawValue === '' ? null : Number(rawValue);
    if (bpm !== null && (!Number.isFinite(bpm) || bpm <= 0)) {
      this.bpmErrorMessage.set('Enter a BPM greater than 0, or clear the field to remove it.');
      return;
    }

    this.bpmSaveLoading.set(true);
    this.bpmErrorMessage.set(null);

    try {
      await this.bpmService.setSongBpm(song.id, bpm);
      if (bpm == null) {
        delete song.bpm;
        delete song.bpm_source;
      } else {
        song.bpm = bpm;
        song.bpm_source = 'manual';
      }
      this.closeBpmModal();
    } catch (error) {
      console.error('Failed to save BPM', error);
      this.bpmErrorMessage.set('Failed to save BPM.');
    } finally {
      this.bpmSaveLoading.set(false);
    }
  }

  async analyzeSongBpm(song: Song, event: Event): Promise<void> {
    event.stopPropagation();
    this.rowMenuSongId.set(null);
    this.bpmAnalyzeLoadingSongId.set(song.id);

    try {
      const result = await this.bpmService.analyzeSong(song.id);
      if (result.bpm == null) {
        delete song.bpm;
        delete song.bpm_source;
      } else {
        song.bpm = result.bpm;
        song.bpm_source = result.bpm_source ?? 'aubio';
      }
    } catch (error) {
      console.error('Failed to analyze BPM', error);
    } finally {
      this.bpmAnalyzeLoadingSongId.set(null);
    }
  }

  isAnalyzingSongBpm(song: Song): boolean {
    return this.bpmAnalyzeLoadingSongId() === song.id;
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

  async createAndAddToPlaylist(song: Song): Promise<void> {
    const name = this.newPlaylistName().trim();
    if (!name) return;

    this.newPlaylistLoading.set(true);

    let playlist;
    try {
      playlist = await this.playlistsService.createPlaylist(name);
    } catch (error) {
      console.error('Failed to create playlist', error);
      this.showToast('Failed to create playlist.', 'error');
      this.newPlaylistLoading.set(false);
      return;
    }

    try {
      await this.playlistsService.addSongs(playlist.id, [song.id]);
    } catch (error) {
      console.error('Failed to add song to playlist', error);
      this.showToast('Playlist created, but failed to add the song.', 'error');
      this.newPlaylistLoading.set(false);
      return;
    }

    this.newPlaylistLoading.set(false);
    this.closeAddToPlaylistModal();
    this.showToast(`Added to "${name}".`, 'success');
  }

  private showToast(message: string, type: 'success' | 'error' = 'error'): void {
    if (this.toastTimeout) {
      clearTimeout(this.toastTimeout);
    }
    this.toastType.set(type);
    this.toastMessage.set(message);
    this.toastTimeout = setTimeout(() => this.toastMessage.set(null), 4000);
  }

  hasArtworkFailed(key: string): boolean {
    return this.failedPlaylistArtwork().has(key);
  }

  onPlaylistArtworkError(url: string): void {
    this.failedPlaylistArtwork.update((set) => {
      const next = new Set(set);
      next.add(url);
      return next;
    });
  }

  getPlaylistArtworkUrl(playlist: PlaylistSummary): string {
    if (playlist.has_custom_cover) {
      return playlistCoverUrl(playlist.id, ARTWORK_SIZE.SMALL);
    }

    const albumId = playlist.cover_album_ids?.[0];
    if (!albumId) {
      return '';
    }

    return this.getSongAlbumArtworkUrl(albumId);
  }

  // ─── Column menu helpers ───────────────────────────────────────────

  /**
   * Checks if a column is selected by the user (independent of auto-hide).
   * Used by the column menu to show the user's intent rather than
   * the effective visibility.
   */
  isColumnUserSelected(columnId: string): boolean {
    const col = columnId as TracklistColumn;
    return this.selectedColumns().includes(col);
  }

  /**
   * Checks if a column is currently auto-hidden due to space constraints.
   */
  isColumnAutoHidden(columnId: string): boolean {
    return this.autoHiddenColumns().has(columnId);
  }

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
          'bpm',
          'play_count',
          'artist',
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
    if (columns.includes('artist')) order.push('artist');
    if (columns.includes('album')) order.push('album');
    if (columns.includes('format')) order.push('format');
    if (columns.includes('bpm')) order.push('bpm');
    if (columns.includes('play_count')) order.push('play_count');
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
