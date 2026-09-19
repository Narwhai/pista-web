import {
  afterNextRender,
  Component,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
  ChangeDetectionStrategy,
} from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';

import { Song } from '../../_shared/models/song';
import { AudioService } from '../../services/audio';
import { LibraryService } from '../../services/library';
import { TracklistComponent } from '../shared/tracklist/tracklist';

/**
 * Full-screen search overlay for the mobile shell, opened from the Search
 * bottom-nav tab. Results are kept local to this component — unlike the
 * desktop sidebar search, it does not mutate the global library song list.
 */
@Component({
  selector: 'app-mobile-search',
  standalone: true,
  imports: [LucideDynamicIcon, TracklistComponent],
  templateUrl: './mobile-search.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  host: {
    '(keydown.escape)': 'closed.emit()',
  },
})
export class MobileSearchComponent {
  private readonly library = inject(LibraryService);
  private readonly audio = inject(AudioService);

  /** Emitted when the overlay should close. */
  readonly closed = output();

  protected readonly query = signal('');
  protected readonly results = signal<Song[]>([]);
  protected readonly searching = signal(false);
  protected readonly hasSearched = signal(false);

  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  /** Guards against out-of-order responses landing while typing quickly. */
  private searchToken = 0;

  constructor() {
    afterNextRender(() => {
      this.searchInput()?.nativeElement.focus();
    });
  }

  protected async onQueryInput(value: string): Promise<void> {
    this.query.set(value);
    const trimmed = value.trim();
    const token = ++this.searchToken;

    if (!trimmed) {
      this.results.set([]);
      this.searching.set(false);
      this.hasSearched.set(false);
      return;
    }

    this.searching.set(true);
    try {
      const songs = await this.library.searchSongs(trimmed);
      if (token !== this.searchToken) return;
      this.results.set(songs);
      this.hasSearched.set(true);
    } catch (error) {
      if (token !== this.searchToken) return;
      console.error('Mobile search failed', error);
      this.results.set([]);
      this.hasSearched.set(true);
    } finally {
      if (token === this.searchToken) {
        this.searching.set(false);
      }
    }
  }

  protected clearQuery(): void {
    this.searchToken += 1;
    this.query.set('');
    this.results.set([]);
    this.searching.set(false);
    this.hasSearched.set(false);
    this.searchInput()?.nativeElement.focus();
  }

  protected onSongPlay(song: Song): void {
    void this.audio.startSource(this.results(), song, {
      sourceKind: 'search',
      sourceDisplay: 'Search results',
    });
    this.closed.emit();
  }
}
