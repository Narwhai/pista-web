import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';

import { PlaylistsService } from '../../services/playlists';
import { PlaylistSummary } from '../../_shared/models/playlist';
import { ViewConfigService } from '../../services/view-config';
import { ViewControlsComponent } from '../view-controls/view-controls';

@Component({
  selector: 'app-playlist-browser',
  standalone: true,
  imports: [LucideAngularModule, ViewControlsComponent],
  templateUrl: './playlist-browser.html',
  styleUrl: './playlist-browser.css'
})
export class PlaylistBrowserComponent {
  private playlistsService = inject(PlaylistsService);
  private router = inject(Router);
  private configService = inject(ViewConfigService);

  playlists = computed(() => this.playlistsService.playlists());

  viewConfig = computed(() => this.configService.getConfig('playlist-browser')());

  loading = signal(true);

  constructor() {
    this.loadPlaylists();
  }

  ngOnInit(): void {
    const config = this.configService.getConfig('playlist-browser')();
    if (config.level !== 'playlist') {
      this.configService.setLevel('playlist-browser', 'playlist');
    }
    if (config.layout !== 'grid' && config.layout !== 'list') {
      this.configService.setLayout('playlist-browser', 'grid');
    }
  }

  async loadPlaylists() {
    this.loading.set(true);
    await this.playlistsService.refreshPlaylists();
    this.loading.set(false);
  }

  async createPlaylist(): Promise<void> {
    const name = prompt('Playlist name');
    if (!name) return;
    const playlist = await this.playlistsService.createPlaylist(name);
    await this.playlistsService.refreshPlaylists();
    this.router.navigate(['/library/playlist', playlist.id]);
  }

  openPlaylist(playlist: PlaylistSummary): void {
    this.router.navigate(['/library/playlist', playlist.id]);
  }

  formatDuration(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  getArtworkUrl(playlist: PlaylistSummary, index: number): string {
    // Placeholder: use playlist id to grab album artwork from first items when available.
    // For now return empty string to show placeholder.
    return '';
  }

  getLayout(): 'grid' | 'list' {
    return this.viewConfig().layout ?? 'grid';
  }
}
