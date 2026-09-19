import {
  Component,
  computed,
  effect,
  inject,
  output,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';

import { AudioService } from '../../services/audio';
import { ARTWORK_SIZE, songArtworkUrl } from '../../services/artwork-url';
import { formatArtistNames } from '../../services/artist-utils';

/**
 * Mini-player docked above the bottom navigation in the mobile shell.
 * Shows the current song with play/pause and next controls; tapping the
 * body expands the full-screen now-playing sheet.
 */
@Component({
  selector: 'app-mini-player',
  standalone: true,
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './mini-player.html',
})
export class MiniPlayerComponent {
  protected readonly audio = inject(AudioService);

  /** Emitted when the user taps the player body to open the now-playing sheet. */
  readonly expand = output();

  protected readonly showFallbackIcon = signal(true);
  protected readonly artworkUrl = computed(() => {
    const song = this.audio.currentSong();
    return song ? songArtworkUrl(song.id, ARTWORK_SIZE.THUMB) : '';
  });

  private readonly resetArtworkFallbackEffect = effect(() => {
    this.audio.currentSong();
    this.showFallbackIcon.set(true);
  });

  protected readonly formatArtistNames = formatArtistNames;

  protected onArtworkLoad(): void {
    this.showFallbackIcon.set(false);
  }

  protected onArtworkError(): void {
    this.showFallbackIcon.set(true);
  }

  protected onTogglePlay(event: Event): void {
    event.stopPropagation();
    this.audio.togglePlay();
  }

  protected onNext(event: Event): void {
    event.stopPropagation();
    this.audio.next();
  }

  protected onExpand(): void {
    this.expand.emit();
  }
}
