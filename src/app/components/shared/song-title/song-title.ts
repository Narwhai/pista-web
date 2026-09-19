import { Component, input, inject, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { Song } from '../../../_shared/models/song';
import { Artist } from '../../../_shared/models/artist';

@Component({
  selector: 'app-song-title',
  imports: [],
  templateUrl: './song-title.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './song-title.css',
})
export class SongTitleComponent {
  private router = inject(Router);

  readonly song = input.required<Song>();

  /**
   * Gets unique featured artists (excluding those in primary)
   */
  getUniqueFeaturedArtists(): Artist[] {
    const song = this.song();
    if (!song.featured_artists || song.featured_artists.length === 0) {
      return [];
    }

    const primaryIds = new Set(song.primary_artists?.map((a: Artist) => a.id) || []);
    return song.featured_artists.filter((a: Artist) => !primaryIds.has(a.id));
  }

  /**
   * Navigate to artist page
   */
  navigateToArtist(artist: Artist, event: Event): void {
    event.stopPropagation();
    this.router.navigate(['/artist', artist.name]);
  }

  /**
   * Cleans the song title by removing embedded featured artist markers
   * when the song has featured artists in metadata.
   * This prevents duplication like "Flowers (feat. Father) (feat. Father)"
   */
  getCleanTitle(): string {
    let title = this.song().title;

    // Only clean if we have featured artists to display
    const featuredArtists = this.getUniqueFeaturedArtists();
    if (featuredArtists.length === 0) {
      return title;
    }

    // Patterns to match featured artist markers in the title
    // Matches: (feat. Artist), (ft. Artist), (featuring Artist), feat. Artist, ft. Artist
    const patterns = [
      /\s*[\(\[]\s*(?:feat\.?|ft\.?|featuring)\s+[^\)\]]+[\)\]]/i, // (feat. X), [ft. X], (featuring X)
      /\s*(?:feat\.?|ft\.?|featuring)\s+.+$/i, // feat. X, ft. X at end of title
    ];

    // Apply each pattern
    for (const pattern of patterns) {
      title = title.replace(pattern, '');
    }

    // Clean up any double spaces left behind
    title = title.replace(/\s+/g, ' ').trim();

    return title;
  }
}
