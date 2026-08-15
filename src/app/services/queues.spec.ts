import { HttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { Queue, QueueSummary } from '../_shared/models/queue';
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
    get: vi.fn(() => of([savedSummary, draftSummary])),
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
});
