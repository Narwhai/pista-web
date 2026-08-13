import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import type { Song } from '../../../_shared/models/song';
import type { PlaylistSummary } from '../../../_shared/models/playlist';
import { AudioService } from '../../../services/audio';
import { BpmService } from '../../../services/bpm';
import { BreakpointService } from '../../../services/breakpoint';
import { PlaylistsService } from '../../../services/playlists';
import { provideLucideIcons } from '../../../testing/provide-icons';
import { TracklistComponent } from './tracklist';

class AudioServiceStub {
  readonly currentSong = signal<Song | null>(null);
}

class BpmServiceStub {
  readonly analyzeSong = vi.fn();
  readonly setSongBpm = vi.fn();
}

class PlaylistsServiceStub {
  readonly playlists = signal<PlaylistSummary[]>([]);
  readonly playlistsLoading = signal(false);
  readonly ensurePlaylistsLoaded = vi.fn();
}

// ResizeObserver is stubbed globally in src/test-setup.ts.

function createSong(overrides: Partial<Song> = {}): Song {
  return {
    id: 1,
    path: '/music/example.mp3',
    title: 'Example Song',
    album_id: 1,
    album: 'Example Album',
    primary_artists: [{ id: 10, name: 'Primary Artist' }],
    featured_artists: [],
    year: 2024,
    genre: 'Electronic',
    track_number: 1,
    duration: 125,
    created_at: '2024-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('TracklistComponent', () => {
  const songs = [
    createSong(),
    createSong({ id: 2, title: 'Second Song', track_number: 2, duration: 65 }),
  ];

  async function createFixture(isMobile: boolean): Promise<{
    fixture: ComponentFixture<TracklistComponent>;
    component: TracklistComponent;
  }> {
    await TestBed.configureTestingModule({
      imports: [TracklistComponent],
      providers: [
        provideLucideIcons(),
        { provide: AudioService, useClass: AudioServiceStub },
        { provide: BpmService, useClass: BpmServiceStub },
        { provide: PlaylistsService, useClass: PlaylistsServiceStub },
        { provide: Router, useValue: { navigate: vi.fn() } },
        {
          provide: BreakpointService,
          useValue: { isMobile: signal(isMobile), isCoarsePointer: signal(false) },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(TracklistComponent);
    fixture.componentRef.setInput('songs', songs);
    fixture.componentRef.setInput('showMobileAlbumAction', true);
    fixture.detectChanges();
    await fixture.whenStable();
    return { fixture, component: fixture.componentInstance };
  }

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('renders the desktop table with sortable headers when not mobile', async () => {
    const { fixture } = await createFixture(false);
    const element: HTMLElement = fixture.nativeElement;

    expect(element.querySelector('table')).not.toBeNull();
    expect(element.querySelector('ul')).toBeNull();
  });

  it('renders mobile list rows instead of the table when mobile', async () => {
    const { fixture } = await createFixture(true);
    const element: HTMLElement = fixture.nativeElement;

    expect(element.querySelector('table')).toBeNull();
    const rows = element.querySelectorAll('li');
    expect(rows.length).toBe(songs.length);
    expect(rows[0].textContent).toContain('Example Song');
    expect(rows[0].textContent).toContain('Primary Artist');
    expect(rows[0].textContent).toContain('2:05');
  });

  it('plays a song on single tap of a mobile row', async () => {
    const { fixture, component } = await createFixture(true);
    const played: Song[] = [];
    component.songDoubleClick.subscribe((song) => played.push(song));

    const row = fixture.nativeElement.querySelector('li') as HTMLElement;
    row.click();

    expect(played).toEqual([songs[0]]);
  });

  it('offers album and artist navigation actions in mobile row menus', async () => {
    const { fixture } = await createFixture(true);
    const actionsButton = fixture.nativeElement.querySelector('button[aria-label="Song actions"]');

    if (!(actionsButton instanceof HTMLButtonElement)) {
      throw new Error('Expected a mobile song actions button.');
    }

    actionsButton.click();
    fixture.detectChanges();
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('[data-mobile-row-action="go-to-album"]')).not.toBeNull();
    expect(element.querySelector('[data-mobile-row-action="go-to-artist"]')?.textContent).toContain(
      'Primary Artist',
    );
  });

  it('hides album navigation for a mobile tracklist already in an album context', async () => {
    const { fixture } = await createFixture(true);
    fixture.componentRef.setInput('showMobileAlbumAction', false);
    fixture.detectChanges();

    const actionsButton = fixture.nativeElement.querySelector('button[aria-label="Song actions"]');
    if (!(actionsButton instanceof HTMLButtonElement)) {
      throw new Error('Expected a mobile song actions button.');
    }

    actionsButton.click();
    fixture.detectChanges();
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('[data-mobile-row-action="go-to-album"]')).toBeNull();
    expect(element.querySelector('[data-mobile-row-action="go-to-artist"]')).not.toBeNull();
  });

  it('opens the row menu from the mobile actions button without playing', async () => {
    const { fixture, component } = await createFixture(true);
    const played: Song[] = [];
    component.songDoubleClick.subscribe((song) => played.push(song));

    const button = fixture.nativeElement.querySelector(
      'button[aria-label="Song actions"]',
    ) as HTMLButtonElement;
    button.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(played).toEqual([]);
    expect(component.rowMenuSong()?.id).toBe(songs[0].id);
  });
});
