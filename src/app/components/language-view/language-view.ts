import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';

import { Song } from '../../_shared/models/song';
import { AudioService } from '../../services/audio';
import { TracklistComponent } from '../shared/tracklist/tracklist';

@Component({
  selector: 'app-language-view',
  standalone: true,
  imports: [TracklistComponent, LucideAngularModule],
  templateUrl: './language-view.html',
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

  totalDuration = computed(() => this.songs().reduce((sum, s) => sum + s.duration, 0));

  playSong(song: Song): void {
    void this.audio.startSource(this.songs(), song, {
      sourceKind: 'library',
      sourceDisplay: this.language(),
    });
  }

  formatTotalDuration(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);

    if (hours > 0) {
      return `${hours} hr ${mins} min`;
    }
    return `${mins} min`;
  }

  goBack() {
    this.router.navigate(['/']);
  }
}
