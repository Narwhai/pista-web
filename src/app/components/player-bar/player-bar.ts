import { Component, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';

import { AudioService } from '../../services/audio';
import { songArtworkUrl, ARTWORK_SIZE } from '../../services/artwork-url';

@Component({
  selector: 'app-player-bar',
  standalone: true,
  imports: [LucideAngularModule],
  templateUrl: './player-bar.html',
  styleUrl: './player-bar.css',
})
export class PlayerBarComponent {
  protected readonly audio = inject(AudioService);
  private readonly router = inject(Router);
  protected readonly showFallbackIcon = signal(true);
  protected readonly formattedCurrentTime = computed(() =>
    this.formatTime(this.audio.currentTime()),
  );
  protected readonly formattedDuration = computed(() => this.formatTime(this.audio.duration()));
  protected readonly progressPercent = computed(() =>
    this.formatPercentage(this.audio.currentTime(), this.audio.duration()),
  );
  protected readonly volumePercent = computed(() => this.formatPercentage(this.audio.volume(), 1));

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

  private formatTime(seconds: number): string {
    if (!Number.isFinite(seconds) || seconds < 0) {
      return '0:00';
    }

    const totalSeconds = Math.floor(seconds);
    const hours = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;

    if (hours > 0) {
      return `${hours}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }

    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  private formatPercentage(value: number, max: number): string {
    if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) {
      return '0%';
    }

    const clampedValue = Math.min(Math.max(value, 0), max);
    return `${(clampedValue / max) * 100}%`;
  }
}
