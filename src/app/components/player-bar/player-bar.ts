import { Component, inject } from '@angular/core';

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

  // Expose utility functions to template
  formatArtistNames = formatArtistNames;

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
