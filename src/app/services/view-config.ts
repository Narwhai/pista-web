import { Injectable, signal } from '@angular/core';

export type GroupBy = 'none' | 'album_artist' | 'album' | 'year';
export type SortBy = 'title' | 'album_artist' | 'album' | 'year';

@Injectable({
  providedIn: 'root'
})
export class ViewConfigService {
  groupBy = signal<GroupBy>('album_artist');
  lastGroupBy = signal<GroupBy>('album_artist'); // Default grouping when switching to Album View
  sortBy = signal<SortBy>('album_artist');

  // Columns visibility
  showArtist = signal(true);
  showAlbum = signal(true);
  showYear = signal(true);
  showGenre = signal(true);
  showDuration = signal(true);

  setGroupBy(group: GroupBy) {
    this.groupBy.set(group);
    if (group !== 'none') {
      this.lastGroupBy.set(group);
    }
  }

  setSortBy(sort: SortBy) {
    this.sortBy.set(sort);
  }
}
