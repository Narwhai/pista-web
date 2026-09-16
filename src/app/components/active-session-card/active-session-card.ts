import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';

import { QueueEntry } from '../../_shared/models/queue';
import { formatArtistNames } from '../../services/artist-utils';
import { ARTWORK_SIZE, songArtworkUrl } from '../../services/artwork-url';
import { AudioService } from '../../services/audio';
import { QueuesService } from '../../services/queues';
import { QueueEntryListComponent } from '../shared/queue-entry-list/queue-entry-list';

/**
 * Simplified single-session view of the active listening queue: current track
 * artwork and details on the left, the upcoming tracklist with drag/drop
 * reordering on the right. Rendered on the home page while the multi-queue
 * feature flag is disabled.
 */
@Component({
  selector: 'app-active-session-card',
  standalone: true,
  imports: [LucideAngularModule, QueueEntryListComponent],
  templateUrl: './active-session-card.html',
})
export class ActiveSessionCardComponent implements OnInit {
  protected readonly queues = inject(QueuesService);
  protected readonly audio = inject(AudioService);

  protected readonly activeQueue = this.queues.activeQueue;
  protected readonly head = computed<QueueEntry | null>(
    () => this.activeQueue()?.entries[0] ?? null,
  );
  protected readonly headerLabel = computed(
    () => this.audio.activeQueueName() ?? 'Listening Session',
  );
  protected readonly artworkUrl = computed(() => {
    const song = this.head()?.song;
    if (song === undefined) {
      return '';
    }
    return songArtworkUrl(song.id, ARTWORK_SIZE.CARD);
  });
  protected readonly showArtworkFallback = signal(true);
  protected readonly formatArtistNames = formatArtistNames;

  ngOnInit(): void {
    this.loadActiveSession();
  }

  protected onArtworkLoad(): void {
    this.showArtworkFallback.set(false);
  }

  protected onArtworkError(): void {
    this.showArtworkFallback.set(true);
  }

  protected formatDuration(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    if (hours > 0) {
      return `${hours} hr ${minutes} min`;
    }
    return `${minutes} min`;
  }

  private loadActiveSession(): void {
    // The service records load errors (including expired sessions) on its own
    // error signal, which this card renders.
    void this.queues.loadActiveQueue().catch(() => undefined);
  }
}
