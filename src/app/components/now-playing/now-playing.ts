import {
  Component,
  computed,
  effect,
  inject,
  output,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { Router } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';

import { AudioService } from '../../services/audio';
import { ARTWORK_SIZE, songArtworkUrl } from '../../services/artwork-url';
import { formatArtistNames } from '../../services/artist-utils';
import { formatPlaybackTime, formatProgressPercent } from '../../services/time-utils';

/**
 * Full-screen now-playing sheet for the mobile shell, expanded from the
 * mini-player. All playback state comes straight from AudioService.
 */
@Component({
  selector: 'app-now-playing',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './now-playing.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  host: {
    '(keydown.escape)': 'closed.emit()',
  },
})
export class NowPlayingComponent {
  protected readonly audio = inject(AudioService);
  private readonly router = inject(Router);

  /** Emitted when the sheet should close. */
  readonly closed = output();
  protected readonly showUpcoming = signal(false);
  protected readonly upcomingEntries = computed(() => this.audio.remainingEntries().slice(1, 6));
  protected readonly formatArtistNames = formatArtistNames;

  protected readonly showFallbackIcon = signal(true);
  protected readonly artworkUrl = computed(() => {
    const song = this.audio.currentSong();
    return song ? songArtworkUrl(song.id, ARTWORK_SIZE.CARD) : '';
  });
  protected readonly formattedCurrentTime = computed(() =>
    formatPlaybackTime(this.audio.currentTime()),
  );
  protected readonly formattedDuration = computed(() => formatPlaybackTime(this.audio.duration()));
  protected readonly progressPercent = computed(() =>
    formatProgressPercent(this.audio.currentTime(), this.audio.duration()),
  );

  private readonly resetArtworkFallbackEffect = effect(() => {
    this.audio.currentSong();
    this.showFallbackIcon.set(true);
  });

  protected onArtworkLoad(): void {
    this.showFallbackIcon.set(false);
  }

  protected onArtworkError(): void {
    this.showFallbackIcon.set(true);
  }

  protected onSeek(value: string): void {
    this.audio.seek(Number(value));
  }

  protected navigateToArtist(artistName: string): void {
    this.closed.emit();
    this.router.navigate(['/artist', encodeURIComponent(artistName)]);
  }
}
