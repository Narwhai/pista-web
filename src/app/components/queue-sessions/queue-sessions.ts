import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';

import { Queue, QueueSummary } from '../../_shared/models/queue';
import { AudioService } from '../../services/audio';
import { QueuesService } from '../../services/queues';
import { QueueEntryListComponent } from '../shared/queue-entry-list/queue-entry-list';

const TEMPORARY_SESSION_PREVIEW_LIMIT = 3;

type QueueNameDialogMode = 'create' | 'rename' | 'save' | null;

@Component({
  selector: 'app-queue-sessions',
  standalone: true,
  imports: [LucideAngularModule, QueueEntryListComponent],
  templateUrl: './queue-sessions.html',
})
export class QueueSessionsComponent implements OnInit {
  protected readonly queues = inject(QueuesService);
  protected readonly audio = inject(AudioService);

  protected readonly savedQueues = this.queues.savedQueues;
  protected readonly draftQueues = this.queues.draftQueues;
  protected readonly activeQueue = this.queues.activeQueue;
  protected readonly hasQueues = computed(
    () => this.savedQueues().length > 0 || this.draftQueues().length > 0,
  );
  protected readonly showAllTemporarySessions = signal(false);
  protected readonly visibleDraftQueues = computed(() => {
    const drafts = this.draftQueues();
    return this.showAllTemporarySessions()
      ? drafts
      : drafts.slice(0, TEMPORARY_SESSION_PREVIEW_LIMIT);
  });
  protected readonly hiddenDraftQueueCount = computed(
    () => this.draftQueues().length - this.visibleDraftQueues().length,
  );
  protected readonly showFullQueue = signal(false);
  protected readonly viewedQueue = signal<Queue | null>(null);
  protected readonly dialogMode = signal<QueueNameDialogMode>(null);
  protected readonly dialogQueue = signal<Queue | QueueSummary | null>(null);
  protected readonly nameDraft = signal('');
  protected readonly formError = signal<string | null>(null);

  ngOnInit(): void {
    void this.queues.ensureQueuesLoaded().catch((error: unknown) => {
      this.formError.set(this.errorMessage(error));
    });
    void this.queues.loadActiveQueue().catch((error: unknown) => {
      this.formError.set(this.errorMessage(error));
    });
  }

  protected openCreateDialog(): void {
    this.dialogMode.set('create');
    this.dialogQueue.set(null);
    this.nameDraft.set('');
    this.formError.set(null);
  }

  protected openRenameDialog(queue: Queue | QueueSummary): void {
    if (queue.kind !== 'saved' || queue.name === null) {
      return;
    }
    this.dialogMode.set('rename');
    this.dialogQueue.set(queue);
    this.nameDraft.set(queue.name);
    this.formError.set(null);
  }

  protected openSaveDraftDialog(): void {
    const queue = this.activeQueue();
    if (queue === null || queue.kind !== 'draft') {
      return;
    }
    this.dialogMode.set('save');
    this.dialogQueue.set(queue);
    this.nameDraft.set('');
    this.formError.set(null);
  }

  protected closeDialog(): void {
    this.dialogMode.set(null);
    this.dialogQueue.set(null);
    this.nameDraft.set('');
    this.formError.set(null);
  }

  protected updateNameDraft(event: Event): void {
    if (!(event.target instanceof HTMLInputElement)) {
      throw new Error('Queue name input is unavailable.');
    }
    this.nameDraft.set(event.target.value);
  }

  protected async submitName(): Promise<void> {
    const name = this.nameDraft().trim();
    if (!name) {
      this.formError.set('A queue name is required.');
      return;
    }

    const mode = this.dialogMode();
    const queue = this.dialogQueue();
    try {
      if (mode === 'create') {
        await this.queues.createSavedQueue(name);
      } else if (mode === 'save') {
        await this.audio.saveActiveDraft(name);
      } else if (mode === 'rename' && queue !== null) {
        await this.queues.updateQueue(queue.id, queue.content_revision, name);
      } else {
        throw new Error('Queue name dialog has no valid action.');
      }
      this.closeDialog();
    } catch (error: unknown) {
      this.formError.set(this.errorMessage(error));
    }
  }

  protected async switchQueue(queue: QueueSummary): Promise<void> {
    try {
      await this.audio.switchQueue(queue.id, queue.content_revision);
    } catch (error: unknown) {
      this.formError.set(this.errorMessage(error));
    }
  }

  protected async viewQueue(queue: QueueSummary): Promise<void> {
    try {
      this.viewedQueue.set(await this.queues.getQueue(queue.id));
    } catch (error: unknown) {
      this.formError.set(this.errorMessage(error));
    }
  }

  protected closeQueueView(): void {
    this.viewedQueue.set(null);
  }

  protected showRemainingTemporarySessions(): void {
    this.showAllTemporarySessions.set(true);
  }

  protected async setMain(queue: Queue | QueueSummary): Promise<void> {
    try {
      await this.queues.updateQueue(queue.id, queue.content_revision, undefined, true);
    } catch (error: unknown) {
      this.formError.set(this.errorMessage(error));
    }
  }

  protected async discardQueue(queue: Queue | QueueSummary): Promise<void> {
    try {
      const wasActive = queue.id === this.activeQueue()?.id;
      await this.queues.discardQueue(queue.id, queue.content_revision);
      if (wasActive) {
        this.audio.clearDiscardedQueue(queue.id);
        this.showFullQueue.set(false);
      }
    } catch (error: unknown) {
      this.formError.set(this.errorMessage(error));
    }
  }

  protected queueLabel(queue: Queue | QueueSummary): string {
    if (queue.name !== null) {
      return queue.name;
    }
    if (queue.source_display !== null) {
      return queue.source_display;
    }
    if (queue.source_kind !== null) {
      return `${queue.source_kind} session`;
    }
    return 'Temporary session';
  }

  protected sourceLabel(queue: Queue | QueueSummary): string {
    if (queue.kind === 'saved') {
      return 'Saved queue';
    }
    if (queue.item_count === 0) {
      return 'Finished temporary session';
    }
    return 'Temporary listening session';
  }

  protected formatDuration(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    if (hours > 0) {
      return `${hours} hr ${minutes} min`;
    }
    return `${minutes} min`;
  }

  protected formatResumePosition(resumePositionMS: number): string {
    const seconds = Math.floor(resumePositionMS / 1000);
    const minutes = Math.floor(seconds / 60);
    return `${minutes}:${(seconds % 60).toString().padStart(2, '0')}`;
  }

  private errorMessage(error: unknown): string {
    if (error instanceof Error) {
      return error.message;
    }
    return 'Queue action failed.';
  }
}
