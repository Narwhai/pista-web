import {
  Component,
  inject,
  OnInit,
  signal,
  computed,
  ChangeDetectionStrategy,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';

import { PlayHistoryService } from '../../services/play-history';
import { AudioService } from '../../services/audio';
import { formatSongDuration } from '../../services/time-utils';
import { PlayHistoryEntry } from '../../_shared/models/play-history';
import { formatArtistNames } from '../../services/artist-utils';

@Component({
  selector: 'app-history',
  standalone: true,
  imports: [RouterLink, LucideDynamicIcon],
  templateUrl: './history.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './history.css',
})
export class HistoryComponent implements OnInit {
  private playHistory = inject(PlayHistoryService);
  private audio = inject(AudioService);

  readonly entries = computed(() => this.playHistory.history());
  readonly isLoading = signal(true);
  readonly pageSize = 100;

  private currentOffset = 0;
  readonly hasMore = signal(false);

  formatArtistNames = formatArtistNames;

  ngOnInit(): void {
    this.currentOffset = 0;
    void this.loadPage();
  }

  private async loadPage(): Promise<void> {
    this.isLoading.set(true);
    await this.playHistory.loadHistory(this.pageSize, this.currentOffset);
    this.isLoading.set(false);
    // Show "Load More" if a full page was returned
    this.hasMore.set(this.playHistory.history().length === this.currentOffset + this.pageSize);
  }

  async loadMore(): Promise<void> {
    this.currentOffset += this.pageSize;
    await this.loadPage();
  }

  playSong(entry: PlayHistoryEntry): void {
    void this.audio.startSource([entry.song], entry.song, {
      sourceKind: 'history',
      sourceDisplay: 'Play history',
    });
  }

  formatDate(dateStr: string): string {
    const date = new Date(dateStr);
    return date.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  formatRelativeTime(dateStr: string): string {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffSecs = Math.floor(diffMs / 1000);
    const diffMins = Math.floor(diffSecs / 60);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffSecs < 60) return 'just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return this.formatDate(dateStr);
  }

  readonly formatDuration = formatSongDuration;

  isCurrentSong(entry: PlayHistoryEntry): boolean {
    const current = this.audio.currentSong();
    return current?.id === entry.song.id;
  }
}
