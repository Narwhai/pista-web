import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Queue, QueueSummary } from '../../../_shared/models/queue';
import { Song } from '../../../_shared/models/song';
import { AudioService } from '../../../services/audio';
import { FeatureFlagsService } from '../../../services/feature-flags';
import { QueuesService } from '../../../services/queues';
import { provideLucideIcons } from '../../../testing/provide-icons';
import { SongQueueActionsComponent } from './song-queue-actions';

class QueuesServiceStub {
  readonly savedQueues = signal<QueueSummary[]>([]);
  readonly draftQueues = signal<QueueSummary[]>([]);
  readonly activeQueue = signal<Queue | null>(null);
  readonly ensureQueuesLoaded = vi.fn(async () => []);
  readonly playNext = vi.fn(async () => createQueue());
  readonly addQueueItems = vi.fn(async () => createQueue());
  readonly createSavedQueue = vi.fn(async () => createQueue());
}

class AudioServiceStub {
  readonly applyActiveQueueMutation = vi.fn();
  readonly saveActiveDraft = vi.fn(async () => createQueue());
}

describe('SongQueueActionsComponent', () => {
  let fixture: ComponentFixture<SongQueueActionsComponent>;
  let queues: QueuesServiceStub;
  let audio: AudioServiceStub;
  let flags: FeatureFlagsService;

  beforeEach(async () => {
    queues = new QueuesServiceStub();
    audio = new AudioServiceStub();

    await TestBed.configureTestingModule({
      imports: [SongQueueActionsComponent],
      providers: [
        provideLucideIcons(),
        { provide: QueuesService, useValue: queues },
        { provide: AudioService, useValue: audio },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SongQueueActionsComponent);
    fixture.componentRef.setInput('song', createSong(7));
    flags = TestBed.inject(FeatureFlagsService);
    fixture.detectChanges();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('shows only Play Next and Add to Queue when the multi-queue flag is off', () => {
    expect(actionLabels()).toEqual(['Play Next', 'Add to Queue']);
  });

  it('targets the active queue from Play Next and Add to Queue', async () => {
    queues.activeQueue.set(createQueue());
    fixture.detectChanges();

    await clickAction('Play Next');
    expect(queues.playNext).toHaveBeenCalledWith(10, [7], 2);
    expect(inlineMessage()).toBe('Added to play next.');

    await clickAction('Add to Queue');
    expect(queues.addQueueItems).toHaveBeenCalledWith(10, [7], 'end', 2);
    expect(audio.applyActiveQueueMutation).toHaveBeenCalledTimes(1);
  });

  it('explains instead of opening a destination picker when no queue is active', async () => {
    await clickAction('Play Next');

    expect(queues.playNext).not.toHaveBeenCalled();
    expect(queues.ensureQueuesLoaded).not.toHaveBeenCalled();
    expect(inlineMessage()).toContain('Play an album or playlist first');
    expect(fixture.nativeElement.textContent).not.toContain('Choose queue destination');

    await clickAction('Add to Queue');
    expect(queues.addQueueItems).not.toHaveBeenCalled();
    expect(inlineMessage()).toContain('Play an album or playlist first');
  });

  it('shows the full multi-queue actions when the flag is on', () => {
    queues.activeQueue.set(createQueue());
    flags.multiQueues.set(true);
    fixture.detectChanges();

    expect(actionLabels()).toEqual([
      'Play Next in Active Queue',
      'Add to Active Queue',
      'Add to Main Queue',
      'Add to Another Queue',
      'Save Active Draft',
    ]);
  });

  function actionLabels(): string[] {
    const root: HTMLElement = fixture.nativeElement;
    return Array.from(root.querySelectorAll('li > button'))
      .map((button) => button.textContent?.trim() ?? '')
      .filter((label) => label.length > 0);
  }

  function inlineMessage(): string | null {
    const root: HTMLElement = fixture.nativeElement;
    const message = root.querySelector('li span.block');
    return message?.textContent?.trim() ?? null;
  }

  async function clickAction(label: string): Promise<void> {
    const root: HTMLElement = fixture.nativeElement;
    const button = Array.from(root.querySelectorAll<HTMLButtonElement>('li > button')).find(
      (candidate) => candidate.textContent?.trim() === label,
    );
    if (button === undefined) {
      throw new Error(`Action "${label}" is unavailable.`);
    }
    button.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
});

function createQueue(): Queue {
  const songs = [createSong(1), createSong(2)];
  return {
    id: 10,
    kind: 'draft',
    name: null,
    is_main: false,
    source_kind: 'album',
    source_id: 4,
    source_display: 'Album session',
    item_count: songs.length,
    duration: songs.length * 180,
    history_count: 0,
    content_revision: 2,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    last_activity_at: '2026-01-01T00:00:00Z',
    saved_at: null,
    is_active: true,
    resume_position_ms: 0,
    entries: songs.map((song, position) => ({
      entry_id: position + 1,
      position,
      song,
    })),
  };
}

function createSong(id: number): Song {
  return {
    id,
    path: `/music/track-${id}.mp3`,
    title: `Track ${id}`,
    album_id: 1,
    album: 'Queue album',
    primary_artists: [{ id: 1, name: 'Queue Artist' }],
    featured_artists: [],
    year: 2026,
    genre: 'Test',
    track_number: id,
    duration: 180,
    created_at: '2026-01-01T00:00:00Z',
  };
}
