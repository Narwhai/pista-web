import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { Queue, QueueSummary } from '../_shared/models/queue';
import { FeatureFlagsService } from './feature-flags';
import { QueuesService } from './queues';

const savedSummary: QueueSummary = {
  id: 1,
  kind: 'saved',
  name: 'Main queue',
  is_main: true,
  source_kind: null,
  source_id: null,
  source_display: null,
  item_count: 2,
  duration: 360,
  history_count: 1,
  content_revision: 4,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  last_activity_at: '2026-01-02T00:00:00Z',
  saved_at: '2026-01-01T00:00:00Z',
  is_active: true,
};

const draftSummary: QueueSummary = {
  ...savedSummary,
  id: 2,
  kind: 'draft',
  name: null,
  is_main: false,
  source_kind: 'album',
  source_id: 44,
  source_display: 'Album session',
  last_activity_at: '2026-01-03T00:00:00Z',
  saved_at: null,
  is_active: false,
};

const activeQueue: Queue = {
  ...savedSummary,
  entries: [],
  resume_position_ms: 0,
};

describe('QueuesService', () => {
  let service: QueuesService;
  const http = {
    get: vi.fn((url: string) => {
      if (url === 'http://localhost:8080/api/queues/active') {
        return of(activeQueue);
      }
      return of([savedSummary, draftSummary]);
    }),
    post: vi.fn(() => of(activeQueue)),
    patch: vi.fn(() => of(activeQueue)),
    delete: vi.fn(() => of(undefined)),
  };

  beforeEach(() => {
    http.get.mockClear();
    http.post.mockClear();
    http.patch.mockClear();
    http.delete.mockClear();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpClient, useValue: http }],
    });
    TestBed.inject(FeatureFlagsService).multiQueues.set(true);
    service = TestBed.inject(QueuesService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('deduplicates the queue list request and separates saved and draft summaries', async () => {
    const [first, second] = await Promise.all([
      service.ensureQueuesLoaded(),
      service.ensureQueuesLoaded(),
    ]);

    expect(http.get).toHaveBeenCalledTimes(1);
    expect(first).toHaveLength(2);
    expect(second).toHaveLength(2);
    expect(service.savedQueues()).toEqual([savedSummary]);
    expect(service.draftQueues()).toEqual([draftSummary]);
  });

  it('reconciles an active mutation response into the active queue and summary cache', async () => {
    await service.ensureQueuesLoaded();
    const updated: Queue = {
      ...activeQueue,
      content_revision: 5,
      item_count: 3,
      duration: 540,
    };
    http.post.mockReturnValueOnce(of(updated));

    const queue = await service.advanceQueue(updated.id, 99, activeQueue.content_revision);

    expect(queue).toEqual(updated);
    expect(service.activeQueue()).toEqual(updated);
    expect(service.savedQueues()[0]?.content_revision).toBe(5);
    expect(service.savedQueues()[0]?.item_count).toBe(3);
  });

  it('replaces the expired-session notice once a new active queue is applied', async () => {
    http.get.mockImplementationOnce(() => throwError(() => new HttpErrorResponse({ status: 410 })));
    await expect(service.loadActiveQueue()).resolves.toBeNull();
    expect(service.error()).toContain('Your temporary listening session expired');
    expect(service.error()).toContain('Choose a queue');

    const freshQueue: Queue = { ...activeQueue, id: 3, kind: 'draft' };
    http.post.mockReturnValueOnce(of(freshQueue));
    await service.createDraftQueue({ source_kind: 'album', song_ids: [1] });

    expect(service.error()).toBeNull();
    expect(service.activeQueue()?.id).toBe(3);
  });

  describe('with the multi-queue feature flag disabled', () => {
    let singleSessionService: QueuesService;

    beforeEach(() => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [{ provide: HttpClient, useValue: http }],
      });
      // The fresh FeatureFlagsService keeps multiQueues disabled by default.
      singleSessionService = TestBed.inject(QueuesService);
    });

    it('rejects multi-queue operations without issuing HTTP requests', async () => {
      await expect(singleSessionService.loadQueues()).rejects.toThrow(/disabled/);
      await expect(singleSessionService.ensureQueuesLoaded()).rejects.toThrow(/disabled/);
      await expect(singleSessionService.refreshQueues()).rejects.toThrow(/disabled/);
      await expect(singleSessionService.createSavedQueue('Gym')).rejects.toThrow(/disabled/);
      await expect(singleSessionService.getQueue(1)).rejects.toThrow(/disabled/);
      await expect(singleSessionService.activateQueue(1, 4)).rejects.toThrow(/disabled/);
      await expect(singleSessionService.updateQueue(1, 4, 'Renamed')).rejects.toThrow(/disabled/);
      await expect(singleSessionService.saveDraftQueue(1, 'Gym', 4)).rejects.toThrow(/disabled/);

      expect(http.get).not.toHaveBeenCalled();
      expect(http.post).not.toHaveBeenCalled();
      expect(http.patch).not.toHaveBeenCalled();
      expect(http.delete).not.toHaveBeenCalled();
    });

    it('still performs single-session operations', async () => {
      await singleSessionService.loadActiveQueue();
      expect(http.get).toHaveBeenCalledWith('http://localhost:8080/api/queues/active');

      http.post.mockReturnValueOnce(of(activeQueue));
      await singleSessionService.createDraftQueue({
        source_kind: 'album',
        song_ids: [1],
        start_index: 0,
      });
      expect(http.post).toHaveBeenCalledWith('http://localhost:8080/api/queues/drafts', {
        source_kind: 'album',
        song_ids: [1],
        start_index: 0,
      });

      http.delete.mockReturnValueOnce(of(undefined));
      await singleSessionService.discardQueue(2, 4);
      expect(http.delete).toHaveBeenCalledWith('http://localhost:8080/api/queues/2', {
        body: { revision: 4 },
      });

      http.post.mockReturnValueOnce(of(activeQueue));
      await singleSessionService.playNext(1, [7], 4);
      expect(http.post).toHaveBeenCalledWith('http://localhost:8080/api/queues/1/items', {
        song_ids: [7],
        placement: 'next',
        revision: 4,
      });
    });

    it('explains an expired session in single-session terms', async () => {
      http.get.mockImplementationOnce(() =>
        throwError(() => new HttpErrorResponse({ status: 410 })),
      );

      await expect(singleSessionService.loadActiveQueue()).resolves.toBeNull();

      expect(singleSessionService.error()).toContain('Your temporary listening session expired');
      expect(singleSessionService.error()).toContain('Play an album, playlist, or ordered result');
    });
  });
});
