import { Component, EventEmitter, Input, Output } from '@angular/core';
import { Router } from '@angular/router';
import { Album } from '../../../_shared/models/album';
import { formatArtistNames } from '../../../services/artist-utils';

@Component({
  selector: 'app-album-card',
  standalone: true,
  imports: [],
  templateUrl: './album-card.html',
  styleUrl: './album-card.css'
})
export class AlbumCardComponent {
  @Input({ required: true }) album!: Album;
  @Input() variant: 'full' | 'compact' = 'full';
  @Input() showArtists = false;
  @Input() navigateOnClick = true;

  @Output() albumClick = new EventEmitter<Album>();

  constructor(private router: Router) {}

  /**
   * Expose formatArtistNames utility to template
   */
  formatArtistNames = formatArtistNames;

  /**
   * Gets the artwork URL for the album
   */
  getArtworkUrl(): string {
    const albumId = this.album.id;
    return `http://localhost:8080/api/album-artwork/${albumId}`;
  }

  /**
   * Handles card click - emits event and optionally navigates
   */
  onClick(): void {
    this.albumClick.emit(this.album);

    if (this.navigateOnClick && this.album.id) {
      this.router.navigate(['/album', this.album.id]);
    }
  }

  /**
   * Checks if album has multiple artists
   */
  hasMultipleArtists(): boolean {
    return this.album.artists && this.album.artists.length > 1;
  }
}
