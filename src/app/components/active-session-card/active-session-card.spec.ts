import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Queue } from '../../_shared/models/queue';
import { Song } from '../../_shared/models/song';
import { AudioService } from '../../services/audio';
import { QueuesService } from '../../services/queues';
import { provideLucideIcons } from '../../testing/provide-icons';
import { ActiveSessionCardComponent } from './active-session-card';

class QueuesServiceStub {
  readonly activeQueue = signal<Queue | null>(null);
  readonly error = signal<string | null>(null);
  readonly loadActiveQueue = vi.fn(async () => null);
}

class AudioServiceStub {
  readonly queueError = signal<string | null>(null);
  readonly activeQueueName = signal<string | null>(null);
}

describe('ActiveSessionCardComponent', () => {
  let fixture: ComponentFixture<ActiveSessionCardComponent>;
  let queues: QueuesServiceStub;
  let audio: AudioServiceStub;

  beforeEach(async () => {
    queues = new QueuesServiceStub();
    audio = new AudioServiceStub();

    await TestBed.configureTestingModule({
      imports: [ActiveSessionCardComponent],
      providers: [
        provideLucideIcons(),
        { provide: QueuesService, useValue: queues },
        { provide: AudioService, useValue: audio },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ActiveSessionCardComponent);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('loads the active session on init and shows the empty state when none exists', () => {
    expect(queues.loadActiveQueue).toHaveBeenCalledTimes(1);

    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('Listening Session');
    expect(root.textContent).toContain('No listening session yet');
    expect(root.querySelector('img')).toBeNull();
  });

  it('shows the current track and upcoming entries for the active session', () => {
    queues.activeQueue.set(createQueue());
    audio.activeQueueName.set('Album session');
    fixture.detectChanges();

    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('Album session');
    expect(root.textContent).toContain('3 remaining');
    expect(root.textContent).toContain('Track 1');
    expect(root.textContent).toContain('Queue Artist');
    expect(root.textContent).toContain('Queue album');
    // The current track is presented on the left; the entry list must not
    // repeat it as a separate now-playing section.
    expect(root.textContent).not.toContain('Now playing');
    expect(root.textContent).toContain('Track 2');
    expect(root.textContent).toContain('Track 3');
  });

  it('renders queue load and playback errors', () => {
    queues.error.set('Your temporary listening session expired.');
    audio.queueError.set('Queue playback could not be updated.');
    fixture.detectChanges();

    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('Your temporary listening session expired.');
    expect(root.textContent).toContain('Queue playback could not be updated.');
  });
});

function createQueue(): Queue {
  const songs = [createSong(1), createSong(2), createSong(3)];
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
