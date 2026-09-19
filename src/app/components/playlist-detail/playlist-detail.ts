import {
  Component,
  effect,
  inject,
  input,
  signal,
  computed,
  HostListener,
  ChangeDetectionStrategy,
} from '@angular/core';
import { Router } from '@angular/router';
import { CdkDragDrop, moveItemInArray } from '@angular/cdk/drag-drop';
import { LucideDynamicIcon } from '@lucide/angular';

import { PlaylistsService } from '../../services/playlists';
import { Playlist } from '../../_shared/models/playlist';
import { Song } from '../../_shared/models/song';
import { AudioService } from '../../services/audio';
import { formatSongDuration } from '../../services/time-utils';
import { BreakpointService } from '../../services/breakpoint';
import { LibraryService } from '../../services/library';
import { AlbumTracklistComponent } from '../shared/album-tracklist/album-tracklist';
import { albumArtworkUrl, playlistCoverUrl, ARTWORK_SIZE } from '../../services/artwork-url';

@Component({
  selector: 'app-playlist-detail',
  standalone: true,
  imports: [LucideDynamicIcon, AlbumTracklistComponent],
  templateUrl: './playlist-detail.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './playlist-detail.css',
})
export class PlaylistDetailComponent {
  private playlistsService = inject(PlaylistsService);
  private router = inject(Router);
  private audio = inject(AudioService);
  private library = inject(LibraryService);
  private breakpoint = inject(BreakpointService);

  /** Mobile rows reorder via press-and-hold instead of immediate drag. */
  protected readonly reorderHint = computed(() =>
    this.breakpoint.isCoarsePointer()
      ? 'Press and hold a track, then drag to reorder'
      : 'Drag to reorder tracks',
  );

  id = input.required<string>();

  playlist = signal<Playlist | null>(null);
  loading = signal(true);
  error = signal<string | null>(null);
  quickAddMode = signal(false);
  filter = signal('');

  constructor() {
    effect(() => {
      const id = this.id();
      if (id) {
        this.loadPlaylist();
      }
    });
  }

  @HostListener('window:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      this.undo();
    }
  }

  async loadPlaylist(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const playlistId = parseInt(this.id(), 10);
      const playlist = await this.playlistsService.getPlaylist(playlistId);
      this.playlist.set(playlist);
    } catch (err) {
      console.error('Failed to load playlist', err);
      this.error.set('Failed to load playlist');
    } finally {
      this.loading.set(false);
    }
  }

  songs = computed(() => (this.playlist()?.items ?? []).map((item) => item.song));

  playlistDuration = computed(() => this.playlist()?.duration ?? null);

  coverImageUrl = computed(() => {
    const playlist = this.playlist();
    if (!playlist?.has_custom_cover) return null;
    return playlistCoverUrl(playlist.id, ARTWORK_SIZE.MEDIUM);
  });

  readonly previewBoxSize = 300;
  showCoverModal = signal(false);
  coverPreviewUrl = signal<string | null>(null);
  coverFile = signal<File | null>(null);
  coverImageWidth = signal(0);
  coverImageHeight = signal(0);
  coverDisplayWidth = signal(0);
  coverDisplayHeight = signal(0);
  coverCropSize = signal(0);
  coverCropX = signal(0);
  coverCropY = signal(0);
  isCoverDragging = signal(false);
  isCoverResizing = signal(false);
  failedArtwork = signal<Set<number>>(new Set());
  private dragStart = { x: 0, y: 0 };
  private dragStartOffset = { x: 0, y: 0 };
  private resizeStartSize = 0;
  private resizeStartPos = { x: 0, y: 0 };

  coverImageOffsetX = computed(() => (this.previewBoxSize - this.coverDisplayWidth()) / 2);
  coverImageOffsetY = computed(() => (this.previewBoxSize - this.coverDisplayHeight()) / 2);

  async playPlaylist(): Promise<void> {
    const playlist = this.playlist();
    const songs = this.songs();
    const firstSong = songs[0];
    if (playlist === null || firstSong === undefined) {
      return;
    }
    await this.audio.startSource(songs, firstSong, {
      sourceKind: 'playlist',
      sourceId: playlist.id,
      sourceDisplay: playlist.name,
    });
  }

  async playSong(song: Song): Promise<void> {
    const playlist = this.playlist();
    const songs = this.songs();
    if (playlist === null || songs.length === 0) {
      return;
    }
    await this.audio.startSource(songs, song, {
      sourceKind: 'playlist',
      sourceId: playlist.id,
      sourceDisplay: playlist.name,
    });
  }

  readonly formatDuration = formatSongDuration;

  formatArtists(artists: Song['primary_artists']): string {
    return (artists ?? []).map((artist) => artist.name).join(', ');
  }

  toggleQuickAdd(): void {
    this.quickAddMode.update((value) => !value);
  }

  getAlbumArtworkUrl(albumId: number): string {
    return albumArtworkUrl(albumId, ARTWORK_SIZE.THUMB);
  }

  onArtworkError(albumId: number): void {
    this.failedArtwork.update((set) => {
      const next = new Set(set);
      next.add(albumId);
      return next;
    });
  }

  hasArtworkFailed(albumId: number): boolean {
    return this.failedArtwork().has(albumId);
  }

  async removeSong(song: Song): Promise<void> {
    const playlist = this.playlist();
    if (!playlist) return;
    const updated = await this.playlistsService.removeSong(playlist.id, song.id);
    this.playlist.set(updated);
  }

  async addSong(song: Song): Promise<void> {
    const playlist = this.playlist();
    if (!playlist) return;
    const updated = await this.playlistsService.addSongs(playlist.id, [song.id]);
    this.playlist.set(updated);
  }

  async onCoverFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }

    if (this.coverPreviewUrl()) {
      URL.revokeObjectURL(this.coverPreviewUrl()!);
    }

    const previewUrl = URL.createObjectURL(file);
    this.coverFile.set(file);
    this.coverPreviewUrl.set(previewUrl);
    this.showCoverModal.set(true);

    const imageBitmap = await createImageBitmap(file);
    const previewSize = this.previewBoxSize;
    const scale = Math.min(previewSize / imageBitmap.width, previewSize / imageBitmap.height);
    const displayWidth = imageBitmap.width * scale;
    const displayHeight = imageBitmap.height * scale;
    const cropSize = Math.min(displayWidth, displayHeight);
    const cropX = (displayWidth - cropSize) / 2;
    const cropY = (displayHeight - cropSize) / 2;

    this.coverImageWidth.set(imageBitmap.width);
    this.coverImageHeight.set(imageBitmap.height);
    this.coverDisplayWidth.set(displayWidth);
    this.coverDisplayHeight.set(displayHeight);
    this.coverCropSize.set(cropSize);
    this.coverCropX.set(cropX);
    this.coverCropY.set(cropY);

    input.value = '';
  }

  closeCoverModal(): void {
    if (this.coverPreviewUrl()) {
      URL.revokeObjectURL(this.coverPreviewUrl()!);
    }
    this.coverPreviewUrl.set(null);
    this.coverFile.set(null);
    this.coverImageWidth.set(0);
    this.coverImageHeight.set(0);
    this.coverDisplayWidth.set(0);
    this.coverDisplayHeight.set(0);
    this.coverCropSize.set(0);
    this.coverCropX.set(0);
    this.coverCropY.set(0);
    this.isCoverDragging.set(false);
    this.isCoverResizing.set(false);
    this.showCoverModal.set(false);
  }

  async saveCover(): Promise<void> {
    const playlist = this.playlist();
    const file = this.coverFile();
    if (!playlist || !file) return;

    try {
      const cropped = await this.cropToSquare(file);
      const updated = await this.playlistsService.uploadCover(playlist.id, cropped);
      this.playlist.set(updated);
      this.closeCoverModal();
    } catch (error) {
      console.error('Failed to upload cover image', error);
    }
  }

  private async cropToSquare(file: File): Promise<Blob> {
    const imageBitmap = await createImageBitmap(file);
    const displayWidth = this.coverDisplayWidth();
    const displayHeight = this.coverDisplayHeight();
    if (!displayWidth || !displayHeight) {
      throw new Error('Preview not ready');
    }

    const scale = imageBitmap.width / displayWidth;
    const size = this.coverCropSize() * scale;
    const offsetX = this.coverCropX() * scale;
    const offsetY = this.coverCropY() * scale;

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to create canvas context');
    }

    ctx.drawImage(imageBitmap, offsetX, offsetY, size, size, 0, 0, size, size);

    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Failed to generate cover blob'));
            return;
          }
          resolve(blob);
        },
        'image/jpeg',
        0.9,
      );
    });
  }

  async renamePlaylist(name: string): Promise<void> {
    const playlist = this.playlist();
    if (!playlist) return;
    const updated = await this.playlistsService.renamePlaylist(playlist.id, name);
    this.playlist.set(updated);
  }

  onCoverPointerDown(event: PointerEvent): void {
    if (!this.coverPreviewUrl()) return;
    const target = event.currentTarget as HTMLElement;
    target.setPointerCapture(event.pointerId);
    this.isCoverDragging.set(true);
    this.dragStart = { x: event.clientX, y: event.clientY };
    this.dragStartOffset = { x: this.coverCropX(), y: this.coverCropY() };
  }

  onCoverResizePointerDown(event: PointerEvent): void {
    event.stopPropagation();
    if (!this.coverPreviewUrl()) return;
    const target = event.currentTarget as HTMLElement;
    target.setPointerCapture(event.pointerId);
    this.isCoverResizing.set(true);
    this.resizeStartPos = { x: event.clientX, y: event.clientY };
    this.resizeStartSize = this.coverCropSize();
  }

  onCoverPointerMove(event: PointerEvent): void {
    if (this.isCoverResizing()) {
      const deltaX = event.clientX - this.resizeStartPos.x;
      const deltaY = event.clientY - this.resizeStartPos.y;
      const delta = Math.max(deltaX, deltaY);

      const maxSize = Math.min(
        this.coverDisplayWidth() - this.coverCropX(),
        this.coverDisplayHeight() - this.coverCropY(),
      );
      const minSize = 48;
      const nextSize = Math.min(Math.max(this.resizeStartSize + delta, minSize), maxSize);
      this.coverCropSize.set(nextSize);
      return;
    }

    if (!this.isCoverDragging()) return;

    const deltaX = event.clientX - this.dragStart.x;
    const deltaY = event.clientY - this.dragStart.y;

    const size = this.coverCropSize();
    const maxOffsetX = Math.max(this.coverDisplayWidth() - size, 0);
    const maxOffsetY = Math.max(this.coverDisplayHeight() - size, 0);

    const nextOffsetX = this.dragStartOffset.x + deltaX;
    const nextOffsetY = this.dragStartOffset.y + deltaY;

    this.coverCropX.set(Math.min(Math.max(nextOffsetX, 0), maxOffsetX));
    this.coverCropY.set(Math.min(Math.max(nextOffsetY, 0), maxOffsetY));
  }

  onCoverPointerUp(): void {
    this.isCoverDragging.set(false);
    this.isCoverResizing.set(false);
  }

  async undo(): Promise<void> {
    const playlist = this.playlist();
    if (!playlist) return;
    try {
      const updated = await this.playlistsService.undoPlaylist(playlist.id);
      this.playlist.set(updated);
    } catch (err) {
      console.error('Failed to undo playlist action', err);
    }
  }

  async drop(event: CdkDragDrop<Song[]>): Promise<void> {
    const playlist = this.playlist();
    if (!playlist) return;

    const items = [...playlist.items];
    moveItemInArray(items, event.previousIndex, event.currentIndex);

    const songIds = items.map((item) => item.song.id);
    try {
      const updated = await this.playlistsService.reorderPlaylist(playlist.id, songIds);
      this.playlist.set(updated);
    } catch (err) {
      console.error('Failed to reorder playlist', err);
    }
  }

  quickAddResults = computed(() => {
    const query = this.filter().toLowerCase();
    const songs = this.library.songs();
    if (!query) return songs;
    return songs.filter((song) => {
      const title = song.title?.toLowerCase() ?? '';
      const album = song.album?.toLowerCase() ?? '';
      const artists = song.primary_artists?.map((a) => a.name.toLowerCase()).join(' ') ?? '';
      return title.includes(query) || album.includes(query) || artists.includes(query);
    });
  });

  onFilterChange(value: string): void {
    this.filter.set(value);
  }

  goBack(): void {
    this.router.navigate(['/library/playlists']);
  }
}
