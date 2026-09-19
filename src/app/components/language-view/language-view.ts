import {
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Router } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';

import { Song } from '../../_shared/models/song';
import { AudioService } from '../../services/audio';
import { formatTotalDuration, sumSongDurations } from '../../services/time-utils';
import { TracklistComponent } from '../shared/tracklist/tracklist';

@Component({
  selector: 'app-language-view',
  standalone: true,
  imports: [TracklistComponent, LucideDynamicIcon],
  templateUrl: './language-view.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './language-view.css',
})
export class LanguageViewComponent {
  private http = inject(HttpClient);
  private router = inject(Router);
  audio = inject(AudioService);

  // Route parameter
  lang = input.required<string>();

  // Component state
  language = signal<string>('');
  songs = signal<Song[]>([]);
  loading = signal(true);
  error = signal<string | null>(null);

  private apiUrl = 'http://localhost:8080/api';

  constructor() {
    effect(() => {
      const lang = this.lang();
      if (lang) {
        this.loadSongs();
      }
    });
  }

  async loadSongs() {
    this.loading.set(true);
    this.error.set(null);

    try {
      const lang = decodeURIComponent(this.lang());
      this.language.set(lang);

      const songs = await firstValueFrom(
        this.http.get<Song[]>(`${this.apiUrl}/languages/${encodeURIComponent(lang)}/songs`),
      );
      this.songs.set(songs || []);
    } catch (err) {
      console.error('Failed to load songs for language:', err);
      this.error.set('Failed to load songs for this language');
    } finally {
      this.loading.set(false);
    }
  }

  totalDuration = computed(() => sumSongDurations(this.songs()));

  playSong(song: Song): void {
    void this.audio.startSource(this.songs(), song, {
      sourceKind: 'library',
      sourceDisplay: this.language(),
    });
  }

  readonly formatTotalDuration = formatTotalDuration;

  goBack() {
    this.router.navigate(['/']);
  }
}
