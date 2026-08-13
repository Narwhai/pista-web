import { Component, inject, computed, input, output, signal, effect } from '@angular/core';
import { Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { Album } from '../../../_shared/models/album';
import { Artist } from '../../../_shared/models/artist';
import { Song } from '../../../_shared/models/song';
import { TracklistComponent, TracklistColumn } from '../tracklist/tracklist';
import { formatArtistNames } from '../../../services/artist-utils';
import { albumArtworkUrl, ARTWORK_SIZE } from '../../../services/artwork-url';

export type ArtworkSize = 'small' | 'medium' | 'large';
export type ArtworkMode = 'single' | 'grid';

@Component({
  selector: 'app-album-tracklist',
  standalone: true,
  imports: [TracklistComponent, LucideAngularModule],
  templateUrl: './album-tracklist.html',
  styleUrl: './album-tracklist.css',
})
export class AlbumTracklistComponent {
  // Full album object (preferred when available)
  readonly album = input<Album>();

  // Individual props (for cases where Album object isn't available)
  readonly albumId = input<number>();
  readonly albumName = input<string>();
  readonly artists = input<Artist[]>();
  readonly year = input<number>();

  // Required: songs to display
  readonly songs = input<Song[]>([]);

  // Tracklist configuration
  readonly columns = input<TracklistColumn[]>(['duration', 'bpm', 'languages', 'release_country']);
  readonly visibleColumns = input<TracklistColumn[] | null>(null);
  readonly showHeader = input(false);
  readonly dragDropEnabled = input(false);
  readonly dragDropData = input<Song[]>([]);
  readonly disableSorting = input(false);
  readonly useRowIndexForTrackNumber = input(false);

  // Header configuration
  readonly artworkSize = input<ArtworkSize>('medium');
  readonly artworkMode = input<ArtworkMode>('single');
  readonly coverImageUrl = input<string | null>(null);
  readonly showTrackCount = input(true);
  readonly showDuration = input(true);
  readonly showPlayButton = input(true);
  readonly playLabel = input('Play Album');
  readonly navigateOnClick = input(true);
  readonly editLabel = input('');
  readonly editContext = input<'auto' | 'album' | 'playlist'>('auto');
  readonly showEditButton = input(true);
  readonly editModalContent = input<string | null>(null);
  readonly editName = input<string | null>(null);

  // Outputs
  readonly albumClick = output<
    | Album
    | {
        id?: number;
        name: string;
      }
  >();
  readonly artistClick = output<Artist>();
  readonly playAlbum = output<Song[]>();
  readonly songDoubleClick = output<Song>();
  readonly dragDrop = output<CdkDragDrop<Song[]>>();
  readonly editNameSave = output<string>();

  private router = inject(Router);

  editDialogId = computed(() => {
    const suffix = this.album()?.id ?? this.albumId() ?? this.albumName() ?? 'default';
    return `album-tracklist-edit-${suffix}`.replace(/\s+/g, '-').toLowerCase();
  });

  // Expose utility to template
  formatArtistNames = formatArtistNames;

  // Computed properties that work with either Album object or individual props
  readonly resolvedAlbumId = computed(() => this.album()?.id ?? this.albumId());

  readonly resolvedEditContext = computed(() => {
    const context = this.editContext();
    if (context !== 'auto') return context;
    return this.album() || this.albumId() ? 'album' : 'playlist';
  });

  /** A single-album tracklist does not need a link back to that same album. */
  readonly showMobileAlbumAction = computed(() => this.resolvedEditContext() === 'playlist');

  readonly editTitle = computed(() => {
    const label = this.editLabel().trim();
    if (label) return label;
    return this.resolvedEditContext() === 'playlist' ? 'Edit Playlist' : 'Edit Album';
  });

  readonly editDescription = computed(() => {
    return this.resolvedEditContext() === 'playlist'
      ? 'Update playlist details and manage tracks.'
      : 'Update album metadata and track information.';
  });

  editNameDraft = signal('');
  isEditingName = signal(false);
  artworkError = signal(false);

  readonly resolvedAlbumName = computed(
    () => this.album()?.name ?? this.albumName() ?? 'Unknown Album',
  );

  readonly resolvedArtists = computed(() => this.album()?.artists ?? this.artists() ?? []);

  readonly resolvedYear = computed(() => this.album()?.year ?? this.year());

  readonly resolvedSongs = computed(() => this.album()?.songs ?? this.songs() ?? []);

  readonly trackCount = computed(() => this.resolvedSongs().length);

  readonly totalDuration = computed(() => {
    const songs = this.resolvedSongs();
    return songs.reduce((total, song) => total + (song.duration || 0), 0);
  });

  readonly coverGridUrls = computed(() => {
    const songs = this.resolvedSongs();
    return [0, 1, 2, 3].map((index) => {
      const song = songs[index];
      return song ? this.getSongAlbumArtworkUrl(song.album_id) : '';
    });
  });

  // Artwork size classes (smaller on phones, full size from md up)
  readonly artworkSizeClass = computed(() => {
    switch (this.artworkSize()) {
      case 'small':
        return 'w-16 h-16';
      case 'large':
        return 'w-28 h-28 md:w-48 md:h-48';
      default:
        return 'w-24 h-24 md:w-36 md:h-36';
    }
  });

  /** Pixel dimension for the current artwork size (used for width/height attrs). */
  readonly artworkSizePx = computed(() => {
    switch (this.artworkSize()) {
      case 'small':
        return 64;
      case 'large':
        return 192;
      default:
        return 144;
    }
  });

  /** Backend resize bucket for the current artwork size. */
  readonly artworkRequestSize = computed(() => {
    switch (this.artworkSize()) {
      case 'small':
        return ARTWORK_SIZE.SMALL;
      case 'large':
        return ARTWORK_SIZE.LARGE;
      default:
        return ARTWORK_SIZE.MEDIUM;
    }
  });

  /**
   * Gets the artwork URL for the album, sized for the current header.
   */
  getArtworkUrl(): string {
    const id = this.resolvedAlbumId();
    return albumArtworkUrl(id!, this.artworkRequestSize());
  }

  getSongAlbumArtworkUrl(albumId: number): string {
    return albumArtworkUrl(albumId, this.artworkRequestSize());
  }

  /**
   * Formats total duration for display
   */
  formatTotalDuration(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);

    if (hours > 0) {
      return `${hours}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  /**
   * Handles play button click
   */
  onPlayClick(event: Event): void {
    event.stopPropagation();
    this.playAlbum.emit(this.resolvedSongs());
  }

  /**
   * Handles album header click
   */
  onAlbumClick(): void {
    const albumData = this.album() ?? {
      id: this.albumId(),
      name: this.resolvedAlbumName(),
    };
    this.albumClick.emit(albumData);

    if (this.navigateOnClick() && this.resolvedAlbumId()) {
      this.router.navigate(['/album', this.resolvedAlbumId()]);
    }
  }

  /**
   * Handles artist name click
   */
  onArtistClick(artist: Artist, event: Event): void {
    event.stopPropagation();
    this.artistClick.emit(artist);
    this.router.navigate(['/artist', artist.name]);
  }

  /**
   * Handles song double-click from tracklist
   */
  onSongDoubleClick(song: Song): void {
    this.songDoubleClick.emit(song);
  }

  onDragDrop(event: CdkDragDrop<Song[]>): void {
    this.dragDrop.emit(event);
  }

  openEditModal(): void {
    const dialog = document.getElementById(this.editDialogId()) as HTMLDialogElement | null;
    dialog?.showModal();
  }

  closeEditModal(): void {
    const dialog = document.getElementById(this.editDialogId()) as HTMLDialogElement | null;
    dialog?.close();
  }

  startInlineEdit(): void {
    this.isEditingName.set(true);
  }

  cancelInlineEdit(): void {
    const name = this.editName() ?? this.resolvedAlbumName();
    this.editNameDraft.set(name);
    this.isEditingName.set(false);
  }

  onEditNameInput(value: string): void {
    this.editNameDraft.set(value);
  }

  saveEditName(): void {
    const name = this.editNameDraft().trim();
    if (!name) return;
    this.editNameSave.emit(name);
    this.isEditingName.set(false);
  }

  constructor() {
    effect(() => {
      const name = this.editName() ?? this.resolvedAlbumName();
      this.editNameDraft.set(name);
    });
  }
}
