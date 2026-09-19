import {
  Component,
  computed,
  effect,
  inject,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { Router } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';

import { AudioService } from '../../services/audio';
import { songArtworkUrl, ARTWORK_SIZE } from '../../services/artwork-url';
import { formatPlaybackTime, formatProgressPercent } from '../../services/time-utils';

@Component({
  selector: 'app-player-bar',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './player-bar.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './player-bar.css',
})
export class PlayerBarComponent {
  protected readonly audio = inject(AudioService);
  private readonly router = inject(Router);
  protected readonly showFallbackIcon = signal(true);
  protected readonly formattedCurrentTime = computed(() =>
    formatPlaybackTime(this.audio.currentTime()),
  );
  protected readonly formattedDuration = computed(() => formatPlaybackTime(this.audio.duration()));
  protected readonly progressPercent = computed(() =>
    formatProgressPercent(this.audio.currentTime(), this.audio.duration()),
  );
  protected readonly volumePercent = computed(() => formatProgressPercent(this.audio.volume(), 1));

  protected readonly artworkUrl = computed(() => {
    const song = this.audio.currentSong();
    return song ? songArtworkUrl(song.id, ARTWORK_SIZE.THUMB) : '';
  });

  private readonly resetArtworkFallbackEffect = effect(() => {
    this.audio.currentSong();
    this.showFallbackIcon.set(true);
  });

  protected navigateToArtist(artistName: string) {
    this.router.navigate(['/artist', encodeURIComponent(artistName)]);
  }

  protected onArtworkLoad() {
    this.showFallbackIcon.set(false);
  }

  protected onArtworkError() {
    this.showFallbackIcon.set(true);
  }

  protected onSeek(event: Event) {
    const input = event.target as HTMLInputElement;
    this.audio.seek(Number(input.value));
  }

  protected onVolumeChange(event: Event) {
    const input = event.target as HTMLInputElement;
    this.audio.setVolume(Number(input.value));
  }

  protected openQueue(): void {
    void this.router.navigate(['/home']);
  }
}
