import { Component, inject, input, signal, ChangeDetectionStrategy } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';

import { Queue, QueueSummary } from '../../../_shared/models/queue';
import { Song } from '../../../_shared/models/song';
import { AudioService } from '../../../services/audio';
import { FeatureFlagsService } from '../../../services/feature-flags';
import { QueuesService } from '../../../services/queues';

@Component({
  selector: 'app-song-queue-actions',
  standalone: true,
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './song-queue-actions.html',
})
export class SongQueueActionsComponent {
  readonly song = input.required<Song>();

  private readonly queues = inject(QueuesService);
  private readonly audio = inject(AudioService);
  private readonly flags = inject(FeatureFlagsService);

  protected readonly destinationOpen = signal(false);
  protected readonly saveDraftOpen = signal(false);
  protected readonly newQueueName = signal('');
  protected readonly actionMessage = signal<string | null>(null);

  protected readonly savedQueues = this.queues.savedQueues;
  protected readonly draftQueues = this.queues.draftQueues;
  protected readonly activeQueue = this.queues.activeQueue;
  protected readonly multiQueues = this.flags.multiQueues;

  protected async playNext(): Promise<void> {
    const queue = this.activeQueue();
    if (queue === null) {
      if (!this.multiQueues()) {
        this.actionMessage.set(
          'Play an album or playlist first; Play Next needs an active listening session.',
        );
        return;
      }
      this.openDestination('Choose or create a queue before using Play Next.');
      return;
    }
    if (queue.entries.length === 0) {
      if (!this.multiQueues()) {
        this.actionMessage.set(
          'The active listening session is empty. Use Add to Queue instead of Play Next.',
        );
        return;
      }
      this.openDestination(
        'This active queue is empty. Use an explicit Add to Queue destination instead of Play Next.',
      );
      return;
    }
    try {
      await this.queues.playNext(queue.id, [this.song().id], queue.content_revision);
      this.actionMessage.set('Added to play next.');
    } catch (error: unknown) {
      this.actionMessage.set(this.errorMessage(error));
    }
  }

  protected async addToActive(): Promise<void> {
    const queue = this.activeQueue();
    if (queue === null) {
      if (!this.multiQueues()) {
        this.actionMessage.set('Play an album or playlist first to start a listening session.');
        return;
      }
      this.openDestination('Choose or create a destination queue.');
      return;
    }
    await this.addToQueue(queue);
  }

  protected async addToMain(): Promise<void> {
    const mainQueue = this.savedQueues().find((queue) => queue.is_main);
    if (mainQueue === undefined) {
      this.openDestination('No Main queue is set. Choose or create a destination.');
      return;
    }
    await this.addToQueue(mainQueue);
  }

  protected openDestination(message: string | null = null): void {
    this.actionMessage.set(message);
    this.destinationOpen.set(true);
    this.newQueueName.set('');
    void this.queues.ensureQueuesLoaded().catch((error: unknown) => {
      this.actionMessage.set(this.errorMessage(error));
    });
  }

  protected closeDestination(): void {
    this.destinationOpen.set(false);
    this.newQueueName.set('');
  }

  protected async chooseDestination(queue: QueueSummary): Promise<void> {
    await this.addToQueue(queue);
    this.closeDestination();
  }

  protected updateNewQueueName(event: Event): void {
    if (!(event.target instanceof HTMLInputElement)) {
      throw new Error('Queue name input is unavailable.');
    }
    this.newQueueName.set(event.target.value);
  }

  protected async createDestination(): Promise<void> {
    const name = this.newQueueName().trim();
    if (!name) {
      this.actionMessage.set('A queue name is required.');
      return;
    }
    try {
      const queue = await this.queues.createSavedQueue(name);
      await this.addToQueue(queue);
      this.closeDestination();
    } catch (error: unknown) {
      this.actionMessage.set(this.errorMessage(error));
    }
  }

  protected openSaveDraft(): void {
    if (this.activeQueue()?.kind !== 'draft') {
      return;
    }
    this.saveDraftOpen.set(true);
    this.newQueueName.set('');
    this.actionMessage.set(null);
  }

  protected closeSaveDraft(): void {
    this.saveDraftOpen.set(false);
    this.newQueueName.set('');
  }

  protected async saveDraft(): Promise<void> {
    const name = this.newQueueName().trim();
    if (!name) {
      this.actionMessage.set('A queue name is required.');
      return;
    }
    try {
      await this.audio.saveActiveDraft(name);
      this.closeSaveDraft();
    } catch (error: unknown) {
      this.actionMessage.set(this.errorMessage(error));
    }
  }

  private async addToQueue(queue: Queue | QueueSummary): Promise<void> {
    try {
      const updated = await this.queues.addQueueItems(
        queue.id,
        [this.song().id],
        'end',
        queue.content_revision,
      );
      if (updated.is_active) {
        this.audio.applyActiveQueueMutation(updated, false);
      }
      this.actionMessage.set(`Added to ${this.queueName(updated)}.`);
    } catch (error: unknown) {
      this.actionMessage.set(this.errorMessage(error));
    }
  }

  protected queueName(queue: Queue | QueueSummary): string {
    if (queue.name !== null) {
      return queue.name;
    }
    if (queue.source_display !== null) {
      return queue.source_display;
    }
    return 'temporary session';
  }

  private errorMessage(error: unknown): string {
    if (error instanceof Error) {
      return error.message;
    }
    return 'Queue action failed.';
  }
}
