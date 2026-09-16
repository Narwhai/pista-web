import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Queue, QueueSummary } from '../../_shared/models/queue';
import { Song } from '../../_shared/models/song';
import { AudioService } from '../../services/audio';
import { QueuesService } from '../../services/queues';
import { provideLucideIcons } from '../../testing/provide-icons';
import { QueueSessionsComponent } from './queue-sessions';

class QueuesServiceStub {
  readonly savedQueues = signal<QueueSummary[]>([]);
  readonly draftQueues = signal<QueueSummary[]>([
    createDraftSummary(1),
    createDraftSummary(2),
    createDraftSummary(3),
    createDraftSummary(4),
  ]);
  readonly activeQueue = signal<Queue | null>(null);
  readonly error = signal<string | null>(null);

  readonly ensureQueuesLoaded = vi.fn(async () => []);
  readonly loadActiveQueue = vi.fn(async () => null);
  readonly getQueue = vi.fn(async (queueId: number) => createQueue(queueId));
}

class AudioServiceStub {
  readonly switchQueue = vi.fn(async () => undefined);
}

describe('QueueSessionsComponent', () => {
  let fixture: ComponentFixture<QueueSessionsComponent>;
  let queues: QueuesServiceStub;
  let audio: AudioServiceStub;

  beforeEach(async () => {
    queues = new QueuesServiceStub();
    audio = new AudioServiceStub();

    await TestBed.configureTestingModule({
      imports: [QueueSessionsComponent],
      providers: [
        provideLucideIcons(),
        { provide: QueuesService, useValue: queues },
        { provide: AudioService, useValue: audio },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(QueueSessionsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('shows three temporary sessions until Show more is selected', () => {
    expect(temporarySessionNames()).toEqual([
      'Temporary session 1',
      'Temporary session 2',
      'Temporary session 3',
    ]);

    const showMoreButton = findShowMoreButton();
    if (showMoreButton === undefined) {
      throw new Error('Show more button is unavailable.');
    }
    expect(showMoreButton.textContent?.trim()).toBe('Show more (1)');

    showMoreButton.click();
    fixture.detectChanges();

    expect(temporarySessionNames()).toEqual([
      'Temporary session 1',
      'Temporary session 2',
      'Temporary session 3',
      'Temporary session 4',
    ]);
    expect(findShowMoreButton()).toBeUndefined();
  });

  it('opens saved and temporary queues for viewing without switching them', async () => {
    queues.savedQueues.set([createSavedSummary(10)]);
    fixture.detectChanges();

    const savedQueueButton = findViewButton('Saved queue');
    if (savedQueueButton === undefined) {
      throw new Error('Saved queue view control is unavailable.');
    }
    savedQueueButton.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(queues.getQueue).toHaveBeenCalledWith(10);
    const queueViewDialog = findQueueViewDialog();
    expect(queueViewDialog).not.toBeNull();
    if (queueViewDialog === null) {
      throw new Error('Queue view dialog is unavailable.');
    }
    expect(queueViewDialog.querySelector('[aria-label^="Remove"]')).toBeNull();
    expect(audio.switchQueue).not.toHaveBeenCalled();

    const temporaryQueueButton = findViewButton('Temporary session 1');
    if (temporaryQueueButton === undefined) {
      throw new Error('Temporary session view control is unavailable.');
    }
    temporaryQueueButton.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(queues.getQueue).toHaveBeenCalledWith(1);
    expect(audio.switchQueue).not.toHaveBeenCalled();
  });

  function temporarySessionNames(): string[] {
    const root: HTMLElement = fixture.nativeElement;
    return Array.from(root.querySelectorAll('article')).map((card) => {
      const name = card.querySelector('span.truncate.font-medium');
      if (name === null) {
        throw new Error('Temporary session name is unavailable.');
      }
      return name.textContent?.trim() ?? '';
    });
  }

  function findShowMoreButton(): HTMLButtonElement | undefined {
    const root: HTMLElement = fixture.nativeElement;
    return Array.from(root.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Show more'),
    );
  }

  function findViewButton(queueName: string): HTMLButtonElement | undefined {
    const root: HTMLElement = fixture.nativeElement;
    return Array.from(root.querySelectorAll('button')).find(
      (button) => button.getAttribute('aria-label') === `View ${queueName}`,
    );
  }

  function findQueueViewDialog(): Element | null {
    const root: HTMLElement = fixture.nativeElement;
    return root.querySelector('[aria-label="View queue"]');
  }
});

function createDraftSummary(id: number): QueueSummary {
  return {
    id,
    kind: 'draft',
    name: null,
    is_main: false,
    source_kind: 'album',
    source_id: id,
    source_display: `Temporary session ${id}`,
    item_count: 1,
    duration: 180,
    history_count: 0,
    content_revision: 0,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    last_activity_at: '2026-01-01T00:00:00Z',
    saved_at: null,
    is_active: false,
  };
}

function createSavedSummary(id: number): QueueSummary {
  return {
    id,
    kind: 'saved',
    name: 'Saved queue',
    is_main: false,
    source_kind: null,
    source_id: null,
    source_display: null,
    item_count: 1,
    duration: 180,
    history_count: 0,
    content_revision: 0,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    last_activity_at: '2026-01-01T00:00:00Z',
    saved_at: '2026-01-01T00:00:00Z',
    is_active: false,
  };
}

function createQueue(id: number): Queue {
  const summary = id === 10 ? createSavedSummary(id) : createDraftSummary(id);
  return {
    ...summary,
    entries: [
      {
        entry_id: id * 100,
        position: 0,
        song: createSong(id),
      },
    ],
    resume_position_ms: 0,
  };
}

function createSong(id: number): Song {
  return {
    id,
    path: `/music/session-${id}.mp3`,
    title: `Session song ${id}`,
    album_id: id,
    album: 'Session album',
    primary_artists: [{ id, name: 'Session artist' }],
    featured_artists: [],
    year: 2026,
    genre: 'Test',
    track_number: 1,
    duration: 180,
    created_at: '2026-01-01T00:00:00Z',
  };
}
