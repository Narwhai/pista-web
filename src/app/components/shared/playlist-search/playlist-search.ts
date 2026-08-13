import { Component, inject, signal, viewChild, ElementRef } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';
import { PlaylistsService } from '../../../services/playlists';

@Component({
  selector: 'app-playlist-search',
  standalone: true,
  imports: [LucideAngularModule],
  templateUrl: './playlist-search.html',
  styleUrl: './playlist-search.css',
  host: {
    class: 'block w-full md:w-auto',
  },
})
export class PlaylistSearchComponent {
  private playlists = inject(PlaylistsService);

  protected readonly query = signal('');
  private readonly inputRef = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  onSearch(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.query.set(input.value);
    this.playlists.searchPlaylists(input.value);
  }

  clear(): void {
    this.query.set('');
    const el = this.inputRef();
    if (el) {
      el.nativeElement.value = '';
    }
    this.playlists.searchPlaylists('');
  }
}
