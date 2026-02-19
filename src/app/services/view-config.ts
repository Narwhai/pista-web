import { Injectable, signal } from '@angular/core';

export type GroupBy = 'none' | 'album_artist' | 'album' | 'year';
export type SortBy = 'title' | 'album_artist' | 'album' | 'year';
export type GroupSortBy = 'name' | 'year' | 'track_count';
export type ViewMode = 'table' | 'album';

@Injectable({
  providedIn: 'root'
})
export class ViewConfigService {
  viewMode = signal<ViewMode>('album');
  groupBy = signal<GroupBy>('album_artist');
  lastGroupBy = signal<GroupBy>('album_artist');
  sortBy = signal<SortBy>('album_artist');
  groupSortBy = signal<GroupSortBy>('name');

  showArtist = signal(true);
  showAlbum = signal(true);
  showYear = signal(true);
  showGenre = signal(true);
  showDuration = signal(true);
  showProducer = signal(true);
  showEngineer = signal(true);

  setViewMode(mode: ViewMode) {
    this.viewMode.set(mode);
  }

  setGroupBy(group: GroupBy) {
    this.groupBy.set(group);
    if (group !== 'none') {
      this.lastGroupBy.set(group);
    }
  }

  setSortBy(sort: SortBy) {
    this.sortBy.set(sort);
  }

  setGroupSortBy(sort: GroupSortBy) {
    this.groupSortBy.set(sort);
  }
}
