import { Component, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AudioService } from '../../services/audio';

@Component({
  selector: 'app-player-bar',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './player-bar.html',
  styleUrl: './player-bar.css'
})
export class PlayerBarComponent {
  constructor(public audio: AudioService) { }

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
