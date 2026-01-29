import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';

import { AudioService } from '../../services/audio';
import { formatArtistNames } from '../../services/artist-utils';

@Component({
  selector: 'app-player-bar',
  standalone: true,
  imports: [],
  templateUrl: './player-bar.html',
  styleUrl: './player-bar.css',
})
export class PlayerBarComponent {
  audio = inject(AudioService);
  router = inject(Router);

  // Expose utility functions to template
  formatArtistNames = formatArtistNames;

  navigateToArtist(artistName: string) {
    this.router.navigate(['/artist', encodeURIComponent(artistName)]);
  }

  formatTime(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  onSeek(event: Event) {
    const input = event.target as HTMLInputElement;
    this.audio.seek(Number(input.value));
  }

  onVolumeChange(event: Event) {
    const input = event.target as HTMLInputElement;
    this.audio.setVolume(Number(input.value));
  }
}
