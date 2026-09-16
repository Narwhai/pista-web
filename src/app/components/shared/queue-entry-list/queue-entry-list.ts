import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import { Component, computed, inject, input, signal } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';

import { Queue, QueueEntry } from '../../../_shared/models/queue';
import { ARTWORK_SIZE, songArtworkUrl } from '../../../services/artwork-url';
import { formatArtistNames } from '../../../services/artist-utils';
import { AudioService } from '../../../services/audio';
import { QueuesService } from '../../../services/queues';

@Component({
  selector: 'app-queue-entry-list',
  standalone: true,
  imports: [DragDropModule, LucideAngularModule],
  templateUrl: './queue-entry-list.html',
})
export class QueueEntryListComponent {
  readonly queue = input.required<Queue>();
  readonly showAll = input(false);
  readonly readOnly = input(false);
  /** Whether to render the current-track section; the host may show it separately. */
  readonly showHead = input(true);

  private readonly queues = inject(QueuesService);
  private readonly audio = inject(AudioService);

  protected readonly head = computed(() => this.queue().entries[0] ?? null);
  protected readonly allUpcoming = computed(() => this.queue().entries.slice(1));
  private readonly expandedQueueId = signal<number | null>(null);
  protected readonly visibleUpcoming = computed(() => {
    const entries = this.allUpcoming();
    return this.showAll() || this.expandedQueueId() === this.queue().id
      ? entries
      : entries.slice(0, 5);
  });
  protected readonly hiddenUpcomingCount = computed(
    () => this.allUpcoming().length - this.visibleUpcoming().length,
  );
  /** Entry IDs whose artwork failed to load and fall back to an icon. */
  protected readonly artworkFailed = signal<ReadonlySet<number>>(new Set());
  protected readonly formatArtistNames = formatArtistNames;

  protected entryArtworkUrl(entry: QueueEntry): string {
    return songArtworkUrl(entry.song.id, ARTWORK_SIZE.THUMB);
  }

  protected onArtworkError(entryId: number): void {
    this.artworkFailed.update((failed) => new Set(failed).add(entryId));
  }

  protected async removeEntry(entry: QueueEntry): Promise<void> {
    const wasCurrent = entry.entry_id === this.audio.currentEntryId();
    const wasPlaying = this.audio.isPlaying();
    const updated = await this.queues.removeQueueEntry(
      this.queue().id,
      entry.entry_id,
      this.queue().content_revision,
    );
    if (wasCurrent) {
      this.audio.applyActiveQueueMutation(updated, wasPlaying);
    }
  }

  protected showRemainingTracks(): void {
    this.expandedQueueId.set(this.queue().id);
  }

  protected async reorder(event: CdkDragDrop<QueueEntry[]>): Promise<void> {
    if (!this.showAll() || event.previousIndex === event.currentIndex) {
      return;
    }
    const upcoming = [...this.allUpcoming()];
    moveItemInArray(upcoming, event.previousIndex, event.currentIndex);
    await this.queues.reorderQueue(
      this.queue().id,
      upcoming.map((entry) => entry.entry_id),
      this.queue().content_revision,
    );
  }

  protected formatDuration(duration: number): string {
    const hours = Math.floor(duration / 3600);
    const minutes = Math.floor((duration % 3600) / 60);
    const seconds = Math.floor(duration % 60);
    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  }
}
