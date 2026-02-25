import { Component, inject, computed, input, output } from '@angular/core';
import { Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { Album } from '../../../_shared/models/album';
import { Artist } from '../../../_shared/models/artist';
import { Song } from '../../../_shared/models/song';
import { TracklistComponent, TracklistColumn } from '../tracklist/tracklist';
import { formatArtistNames } from '../../../services/artist-utils';

export type ArtworkSize = 'small' | 'medium' | 'large';
export type ArtworkMode = 'single' | 'grid';

@Component({
  selector: 'app-album-tracklist',
  standalone: true,
  imports: [TracklistComponent, LucideAngularModule],
  templateUrl: './album-tracklist.html',
  styleUrl: './album-tracklist.css'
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
  readonly columns = input<TracklistColumn[]>(['duration']);
  readonly showHeader = input(false);
  readonly dragDropEnabled = input(false);
  readonly dragDropData = input<Song[]>([]);
  readonly disableSorting = input(false);
  readonly useRowIndexForTrackNumber = input(false);

  // Header configuration
  readonly artworkSize = input<ArtworkSize>('medium');
  readonly artworkMode = input<ArtworkMode>('single');
  readonly showTrackCount = input(true);
  readonly showDuration = input(true);
  readonly showPlayButton = input(true);
  readonly playLabel = input('Play Album');
  readonly navigateOnClick = input(true);

  // Outputs
  readonly albumClick = output<Album | {
    id?: number;
    name: string;
}>();
  readonly artistClick = output<Artist>();
  readonly playAlbum = output<Song[]>();
  readonly songDoubleClick = output<Song>();
  readonly dragDrop = output<CdkDragDrop<Song[]>>();

  private router = inject(Router);

  // Expose utility to template
  formatArtistNames = formatArtistNames;

  // Computed properties that work with either Album object or individual props
  readonly resolvedAlbumId = computed(() => this.album()?.id ?? this.albumId());

  readonly resolvedAlbumName = computed(() => this.album()?.name ?? this.albumName() ?? 'Unknown Album');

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

  // Artwork size classes
  readonly artworkSizeClass = computed(() => {
    switch (this.artworkSize()) {
      case 'small': return 'w-16 h-16';
      case 'large': return 'w-48 h-48';
      default: return 'w-36 h-36';
    }
  });

  /**
   * Gets the artwork URL for the album
   */
  getArtworkUrl(): string {
    const id = this.resolvedAlbumId();
    return `http://localhost:8080/api/album-artwork/${id}`;
  }

  getSongAlbumArtworkUrl(albumId: number): string {
    return `http://localhost:8080/api/album-artwork/${albumId}`;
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
      name: this.resolvedAlbumName()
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
}
