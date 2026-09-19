import { Component, input, inject, output, signal, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { Album } from '../../../_shared/models/album';
import { formatArtistNames } from '../../../services/artist-utils';
import { albumArtworkUrl, ARTWORK_SIZE } from '../../../services/artwork-url';

@Component({
  selector: 'app-album-card',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './album-card.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './album-card.css',
})
export class AlbumCardComponent {
  private router = inject(Router);

  readonly album = input.required<Album>();
  readonly variant = input<'full' | 'compact'>('full');
  readonly showArtists = input(false);
  readonly navigateOnClick = input(true);
  readonly tags = input<string[]>([]);
  readonly imageError = signal(false);

  readonly albumClick = output<Album>();

  /**
   * Expose formatArtistNames utility to template
   */
  formatArtistNames = formatArtistNames;

  /**
   * Gets the artwork URL for the album, sized for the current variant.
   */
  getArtworkUrl(): string {
    const albumId = this.album().id!;
    const size = this.variant() === 'compact' ? ARTWORK_SIZE.THUMB : ARTWORK_SIZE.CARD;
    return albumArtworkUrl(albumId, size);
  }

  /**
   * Handles image load error by showing placeholder
   */
  onImageError(): void {
    this.imageError.set(true);
  }

  /**
   * Handles card click - emits event and optionally navigates
   */
  onClick(): void {
    const album = this.album();
    this.albumClick.emit(album);

    if (this.navigateOnClick() && album.id) {
      this.router.navigate(['/album', album.id]);
    }
  }

  /**
   * Checks if album has multiple artists
   */
  hasMultipleArtists(): boolean {
    const album = this.album();
    return album.artists && album.artists.length > 1;
  }

  /**
   * Gets the DaisyUI badge class for a role tag
   */
  getBadgeClass(tag: string): string {
    const baseClass = 'badge badge-sm';
    switch (tag.toLowerCase()) {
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
}
