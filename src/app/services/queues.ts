import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import {
  CreateDraftQueueRequest,
  Queue,
  QueueItemPlacement,
  QueuePreviousResult,
  QueueSummary,
} from '../_shared/models/queue';
import { FeatureFlagsService } from './feature-flags';

interface QueueUpdateRequest {
  revision: number;
  name?: string;
  is_main?: boolean;
}

interface AddQueueItemsRequest {
  song_ids: number[];
  placement: QueueItemPlacement;
  anchor_entry_id?: number;
  revision: number;
}

interface QueueErrorPayload {
  error: string;
}

function isQueueErrorPayload(value: unknown): value is QueueErrorPayload {
  return (
    typeof value === 'object' &&
    value !== null &&
    'error' in value &&
    typeof value.error === 'string'
  );
}

@Injectable({
  providedIn: 'root',
})
export class QueuesService {
  private readonly http = inject(HttpClient);
  private readonly flags = inject(FeatureFlagsService);
  private readonly apiUrl = 'http://localhost:8080/api';
  private queuesRequest: Promise<QueueSummary[]> | null = null;
  private activeQueueRequest: Promise<Queue | null> | null = null;

  readonly savedQueues = signal<QueueSummary[]>([]);
  readonly draftQueues = signal<QueueSummary[]>([]);
  readonly activeQueue = signal<Queue | null>(null);
  readonly loading = signal(false);
  readonly loaded = signal(false);
  readonly activeLoading = signal(false);
  readonly mutating = signal(false);
  readonly error = signal<string | null>(null);
  readonly mutationError = signal<string | null>(null);

  async ensureQueuesLoaded(): Promise<QueueSummary[]> {
    if (this.loaded()) {
      return this.allQueues();
    }
    return this.loadQueues();
  }

  async loadQueues(force = false): Promise<QueueSummary[]> {
    this.assertMultiQueuesEnabled();
    if (!force && this.loaded()) {
      return this.allQueues();
    }
    if (this.queuesRequest) {
      return this.queuesRequest;
    }

    this.loading.set(true);
    this.error.set(null);
    const request = firstValueFrom(
      this.http.get<QueueSummary[]>(`${this.apiUrl}/queues?include_drafts=true`),
    )
      .then((queues) => {
        const summaries = queues ?? [];
        this.savedQueues.set(
          this.sortSummaries(summaries.filter((queue) => queue.kind === 'saved')),
        );
        this.draftQueues.set(
          this.sortSummaries(summaries.filter((queue) => queue.kind === 'draft')),
        );
        this.loaded.set(true);
        return summaries;
      })
      .catch((error: unknown) => {
        this.error.set(this.errorMessage(error));
        throw error;
      })
      .finally(() => {
        this.loading.set(false);
        this.queuesRequest = null;
      });
    this.queuesRequest = request;
    return request;
  }

  async refreshQueues(): Promise<QueueSummary[]> {
    return this.loadQueues(true);
  }

  async loadActiveQueue(force = false): Promise<Queue | null> {
    if (!force && this.activeQueue() !== null) {
      return this.activeQueue();
    }
    if (this.activeQueueRequest) {
      return this.activeQueueRequest;
    }

    this.activeLoading.set(true);
    this.error.set(null);
    const request = firstValueFrom(this.http.get<Queue>(`${this.apiUrl}/queues/active`))
      .then((queue) => {
        this.applyQueue(queue);
        return queue;
      })
      .catch((error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status === 404) {
          this.activeQueue.set(null);
          return null;
        }
        if (error instanceof HttpErrorResponse && error.status === 410) {
          this.activeQueue.set(null);
          this.error.set(
            this.flags.multiQueues()
              ? 'Your temporary listening session expired. Choose a queue or start a new session.'
              : 'Your temporary listening session expired. Play an album, playlist, or ordered result to start a new one.',
          );
          return null;
        }
        this.error.set(this.errorMessage(error));
        throw error;
      })
      .finally(() => {
        this.activeLoading.set(false);
        this.activeQueueRequest = null;
      });
    this.activeQueueRequest = request;
    return request;
  }

  async getQueue(queueId: number): Promise<Queue> {
    this.assertMultiQueuesEnabled();
    const queue = await firstValueFrom(this.http.get<Queue>(`${this.apiUrl}/queues/${queueId}`));
    this.applyQueue(queue);
    return queue;
  }

  async createSavedQueue(name: string): Promise<Queue> {
    this.assertMultiQueuesEnabled();
    return this.mutate(async () => {
      const queue = await firstValueFrom(this.http.post<Queue>(`${this.apiUrl}/queues`, { name }));
      this.applyQueue(queue);
      return queue;
    });
  }

  async createDraftQueue(request: CreateDraftQueueRequest): Promise<Queue> {
    return this.mutate(async () => {
      const queue = await firstValueFrom(
        this.http.post<Queue>(`${this.apiUrl}/queues/drafts`, request),
      );
      this.applyQueue(queue);
      return queue;
    });
  }

  async activateQueue(queueId: number, revision: number): Promise<Queue> {
    this.assertMultiQueuesEnabled();
    return this.mutate(async () => {
      const queue = await firstValueFrom(
        this.http.post<Queue>(`${this.apiUrl}/queues/${queueId}/activate`, { revision }),
      );
      this.applyQueue(queue);
      return queue;
    });
  }

  async updateQueue(
    queueId: number,
    revision: number,
    name?: string,
    isMain?: boolean,
  ): Promise<Queue> {
    this.assertMultiQueuesEnabled();
    if (name === undefined && isMain === undefined) {
      throw new Error('A queue update requires a name or Main designation.');
    }
    return this.mutate(async () => {
      const request: QueueUpdateRequest = { revision };
      if (name !== undefined) {
        request.name = name;
      }
      if (isMain !== undefined) {
        request.is_main = isMain;
      }
      const queue = await firstValueFrom(
        this.http.patch<Queue>(`${this.apiUrl}/queues/${queueId}`, request),
      );
      this.applyQueue(queue);
      return queue;
    });
  }

  async saveDraftQueue(queueId: number, name: string, revision: number): Promise<Queue> {
    this.assertMultiQueuesEnabled();
    return this.mutate(async () => {
      const queue = await firstValueFrom(
        this.http.post<Queue>(`${this.apiUrl}/queues/${queueId}/save`, { name, revision }),
      );
      this.applyQueue(queue);
      return queue;
    });
  }

  async discardQueue(queueId: number, revision: number): Promise<void> {
    await this.mutate(async () => {
      await firstValueFrom(
        this.http.delete<void>(`${this.apiUrl}/queues/${queueId}`, { body: { revision } }),
      );
      this.removeQueue(queueId);
    });
  }

  async addQueueItems(
    queueId: number,
    songIds: number[],
    placement: QueueItemPlacement,
    revision: number,
    anchorEntryId?: number,
  ): Promise<Queue> {
    return this.mutate(async () => {
      const request: AddQueueItemsRequest = { song_ids: songIds, placement, revision };
      if (anchorEntryId !== undefined) {
        request.anchor_entry_id = anchorEntryId;
      }
      const queue = await firstValueFrom(
        this.http.post<Queue>(`${this.apiUrl}/queues/${queueId}/items`, request),
      );
      this.applyQueue(queue);
      return queue;
    });
  }

  async playNext(queueId: number, songIds: number[], revision: number): Promise<Queue> {
    return this.addQueueItems(queueId, songIds, 'next', revision);
  }

  async removeQueueEntry(queueId: number, entryId: number, revision: number): Promise<Queue> {
    return this.mutate(async () => {
      const queue = await firstValueFrom(
        this.http.delete<Queue>(`${this.apiUrl}/queues/${queueId}/items/${entryId}`, {
          body: { revision },
        }),
      );
      this.applyQueue(queue);
      return queue;
    });
  }

  async reorderQueue(queueId: number, entryIds: number[], revision: number): Promise<Queue> {
    return this.mutate(async () => {
      const queue = await firstValueFrom(
        this.http.patch<Queue>(`${this.apiUrl}/queues/${queueId}/reorder`, {
          entry_ids: entryIds,
          revision,
        }),
      );
      this.applyQueue(queue);
      return queue;
    });
  }

  async advanceQueue(queueId: number, expectedEntryId: number, revision: number): Promise<Queue> {
    return this.mutate(async () => {
      const queue = await firstValueFrom(
        this.http.post<Queue>(`${this.apiUrl}/queues/${queueId}/advance`, {
          expected_entry_id: expectedEntryId,
          revision,
        }),
      );
      this.applyQueue(queue);
      return queue;
    });
  }

  async previousQueue(
    queueId: number,
    revision: number,
    expectedEntryId?: number,
  ): Promise<QueuePreviousResult> {
    return this.mutate(async () => {
      const request: { revision: number; expected_entry_id?: number } = { revision };
      if (expectedEntryId !== undefined) {
        request.expected_entry_id = expectedEntryId;
      }
      const result = await firstValueFrom(
        this.http.post<QueuePreviousResult>(`${this.apiUrl}/queues/${queueId}/previous`, request),
      );
      this.applyQueue(result.queue);
      return result;
    });
  }

  async persistPlaybackState(
    queueId: number,
    expectedEntryId: number,
    revision: number,
    resumePositionMS: number,
  ): Promise<Queue> {
    return this.mutate(async () => {
      const queue = await firstValueFrom(
        this.http.patch<Queue>(`${this.apiUrl}/queues/${queueId}/playback-state`, {
          expected_entry_id: expectedEntryId,
          revision,
          resume_position_ms: resumePositionMS,
        }),
      );
      this.applyQueue(queue);
      return queue;
    });
  }

  private async mutate<T>(operation: () => Promise<T>): Promise<T> {
    this.mutating.set(true);
    this.mutationError.set(null);
    try {
      return await operation();
    } catch (error: unknown) {
      this.mutationError.set(this.errorMessage(error));
      throw error;
    } finally {
      this.mutating.set(false);
    }
  }

  private assertMultiQueuesEnabled(): void {
    if (!this.flags.multiQueues()) {
      throw new Error(
        'Multi-queue support is disabled; saved queues and queue switching are unavailable.',
      );
    }
  }

  private applyQueue(queue: Queue): void {
    this.upsertSummary(this.toSummary(queue));
    if (queue.is_active) {
      // A successfully applied active queue supersedes stale load errors such
      // as the expired-session notice, which must not outlive the session it
      // describes.
      this.error.set(null);
      this.activeQueue.set(queue);
      return;
    }
    if (this.activeQueue()?.id === queue.id) {
      this.activeQueue.set(queue);
    }
  }

  private removeQueue(queueId: number): void {
    this.savedQueues.update((queues) => queues.filter((queue) => queue.id !== queueId));
    this.draftQueues.update((queues) => queues.filter((queue) => queue.id !== queueId));
    if (this.activeQueue()?.id === queueId) {
      this.activeQueue.set(null);
    }
  }

  private upsertSummary(summary: QueueSummary): void {
    if (summary.kind === 'saved') {
      this.draftQueues.update((queues) => queues.filter((queue) => queue.id !== summary.id));
      this.savedQueues.update((queues) => this.replaceSummary(queues, summary));
      return;
    }
    this.savedQueues.update((queues) => queues.filter((queue) => queue.id !== summary.id));
    this.draftQueues.update((queues) => this.replaceSummary(queues, summary));
  }

  private replaceSummary(queues: QueueSummary[], summary: QueueSummary): QueueSummary[] {
    const index = queues.findIndex((queue) => queue.id === summary.id);
    const next = [...queues];
    if (index === -1) {
      next.push(summary);
    } else {
      next[index] = summary;
    }
    return this.sortSummaries(next);
  }

  private sortSummaries(queues: QueueSummary[]): QueueSummary[] {
    return [...queues].sort((left, right) => {
      if (left.is_main !== right.is_main) {
        return left.is_main ? -1 : 1;
      }
      return right.last_activity_at.localeCompare(left.last_activity_at);
    });
  }

  private allQueues(): QueueSummary[] {
    return [...this.savedQueues(), ...this.draftQueues()];
  }

  private toSummary(queue: Queue): QueueSummary {
    const { entries, resume_position_ms, ...summary } = queue;
    void entries;
    void resume_position_ms;
    return summary;
  }

  private errorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse && isQueueErrorPayload(error.error)) {
      return error.error.error;
    }
    if (error instanceof Error) {
      return error.message;
    }
    return 'Queue request failed.';
  }
}
