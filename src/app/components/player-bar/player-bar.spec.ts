import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import type { Song } from '../../_shared/models/song';
import { AudioService } from '../../services/audio';
import { provideLucideIcons } from '../../testing/provide-icons';
import { PlayerBarComponent } from './player-bar';

class AudioServiceStub {
  readonly currentSong = signal<Song | null>(createSong());
  readonly isPlaying = signal(true);
  readonly currentTime = signal(67);
  readonly duration = signal(3661);
  readonly volume = signal(0.5);
  readonly activeQueueName = signal<string | null>(null);

  readonly previous = vi.fn();
  readonly togglePlay = vi.fn();
  readonly next = vi.fn();
  readonly seek = vi.fn((time: number) => this.currentTime.set(time));
  readonly setVolume = vi.fn((volume: number) => this.volume.set(volume));
}

describe('PlayerBarComponent', () => {
  let component: PlayerBarComponent;
  let fixture: ComponentFixture<PlayerBarComponent>;
  let audioService: AudioServiceStub;
  let router: { navigate: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    audioService = new AudioServiceStub();
    router = { navigate: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [PlayerBarComponent],
      providers: [
        provideLucideIcons(),
        { provide: AudioService, useValue: audioService },
        { provide: Router, useValue: router },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PlayerBarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should render stable, fixed-width time labels and a smooth progress slider', () => {
    const timeLabels = Array.from(
      fixture.nativeElement.querySelectorAll('.player-bar-time') as NodeListOf<HTMLElement>,
    ).map((element) => element.textContent?.trim());
    const progressInput = fixture.nativeElement.querySelector(
      'input[aria-label="Seek within track"]',
    ) as HTMLInputElement;

    expect(timeLabels).toEqual(['1:07', '1:01:01']);
    expect(progressInput.getAttribute('step')).toBe('any');
    expect(progressInput.className).toContain('player-progress-range');
  });

  it('should seek continuously while dragging the progress slider', () => {
    const progressInput = fixture.nativeElement.querySelector(
      'input[aria-label="Seek within track"]',
    ) as HTMLInputElement;

    progressInput.value = '12.5';
    progressInput.dispatchEvent(new Event('input'));

    expect(audioService.seek).toHaveBeenCalledWith(12.5);
  });

  it('should navigate to an artist when the artist link is clicked', () => {
    const artistLink = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;

    artistLink.click();

    expect(router.navigate).toHaveBeenCalledWith(['/artist', 'Primary%20Artist']);
  });

  it('should reuse artist DOM nodes when the song changes but the artist stays the same', async () => {
    const artistLinkBefore = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
    expect(artistLinkBefore.textContent).toBe('Primary Artist');

    // Switch to a different song with the same primary artist (same id)
    audioService.currentSong.set(
      createSong({ id: 99, title: 'Another Song', primary_artists: [{ id: 10, name: 'Primary Artist' }] }),
    );
    fixture.detectChanges();
    await fixture.whenStable();

    const artistLinkAfter = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
    expect(artistLinkAfter.textContent).toBe('Primary Artist');
    expect(artistLinkAfter).toBe(artistLinkBefore);
  });
});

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
    duration: 3661,
    created_at: '2024-01-01T00:00:00Z',
    ...overrides,
  };
}
