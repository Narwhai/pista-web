import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Queue, QueueEntry } from '../../../_shared/models/queue';
import { Song } from '../../../_shared/models/song';
import { AudioService } from '../../../services/audio';
import { QueuesService } from '../../../services/queues';
import { provideLucideIcons } from '../../../testing/provide-icons';
import { QueueEntryListComponent } from './queue-entry-list';

describe('QueueEntryListComponent', () => {
  let fixture: ComponentFixture<QueueEntryListComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [QueueEntryListComponent],
      providers: [
        provideLucideIcons(),
        { provide: AudioService, useValue: {} },
        { provide: QueuesService, useValue: {} },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(QueueEntryListComponent);
    fixture.componentRef.setInput('queue', createQueue());
    fixture.componentRef.setInput('showAll', false);
    fixture.detectChanges();
  });

  it('expands all upcoming tracks after the more-tracks control is selected', () => {
    expect(upcomingTitles()).toEqual(['Track 2', 'Track 3', 'Track 4', 'Track 5', 'Track 6']);

    const showMoreButton = findShowMoreButton();
    if (showMoreButton === undefined) {
      throw new Error('More-tracks control is unavailable.');
    }
    expect(showMoreButton.textContent?.trim()).toBe('+1 more tracks');

    showMoreButton.click();
    fixture.detectChanges();

    expect(upcomingTitles()).toEqual([
      'Track 2',
      'Track 3',
      'Track 4',
      'Track 5',
      'Track 6',
      'Track 7',
    ]);
    expect(findShowMoreButton()).toBeUndefined();
  });

  it('hides the current-track section when showHead is false', () => {
    fixture.componentRef.setInput('showHead', false);
    fixture.detectChanges();

    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).not.toContain('Now playing');
    expect(root.textContent).not.toContain('Track 1');
    expect(root.textContent).not.toContain('This session has no current track.');
    // The upcoming list still renders.
    expect(upcomingTitles()).toEqual(['Track 2', 'Track 3', 'Track 4', 'Track 5', 'Track 6']);
  });

  it('shows album artwork between the drag handle and the song details', () => {
    fixture.componentRef.setInput('showAll', true);
    fixture.detectChanges();

    const rows = upcomingRows();
    expect(rows).toHaveLength(6);

    const firstRow = rows.at(0);
    if (firstRow === undefined) {
      throw new Error('The first upcoming row is unavailable.');
    }
    const [handleSlot, coverSlot, textSlot] = Array.from(firstRow.children);
    expect(handleSlot.classList.contains('cdk-drag-handle')).toBe(true);
    expect(coverSlot.querySelector('img')?.getAttribute('src')).toBe(
      'http://localhost:8080/api/artwork/2?size=50',
    );
    expect(textSlot.textContent).toContain('Track 2');
  });

  it('falls back to an icon when an entry artwork fails to load', () => {
    fixture.componentRef.setInput('showAll', true);
    fixture.detectChanges();

    const rows = upcomingRows();
    const firstRow = rows.at(0);
    const secondRow = rows.at(1);
    if (firstRow === undefined || secondRow === undefined) {
      throw new Error('The upcoming rows are unavailable.');
    }
    const firstImg = firstRow.querySelector('img');
    if (firstImg === null) {
      throw new Error('The first upcoming artwork is unavailable.');
    }

    firstImg.dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(firstRow.querySelector('img')).toBeNull();
    expect(firstRow.textContent).toContain('Track 2');
    expect(secondRow.querySelector('img')).not.toBeNull();
  });

  function upcomingTitles(): string[] {
    const root: HTMLElement = fixture.nativeElement;
    return Array.from(root.querySelectorAll('p.truncate.text-sm.font-medium')).map(
      (title) => title.textContent?.trim() ?? '',
    );
  }

  function upcomingRows(): Element[] {
    const root: HTMLElement = fixture.nativeElement;
    return Array.from(root.querySelectorAll('.cdk-drag'));
  }

  function findShowMoreButton(): HTMLButtonElement | undefined {
    const root: HTMLElement = fixture.nativeElement;
    return Array.from(root.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('more tracks'),
    );
  }
});

function createQueue(): Queue {
  const entries: QueueEntry[] = [];
  for (let position = 0; position < 7; position += 1) {
    entries.push({
      entry_id: position + 1,
      position,
      song: createSong(position + 1),
    });
  }

  return {
    id: 1,
    kind: 'draft',
    name: null,
    is_main: false,
    source_kind: 'album',
    source_id: 1,
    source_display: 'Queue album',
    item_count: entries.length,
    duration: entries.length * 180,
    history_count: 0,
    content_revision: 0,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    last_activity_at: '2026-01-01T00:00:00Z',
    saved_at: null,
    is_active: true,
    entries,
    resume_position_ms: 0,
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
