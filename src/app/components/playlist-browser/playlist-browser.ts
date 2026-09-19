import {
  Component,
  computed,
  inject,
  signal,
  OnInit,
  ChangeDetectionStrategy,
} from '@angular/core';
import { Router } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';

import { PlaylistsService } from '../../services/playlists';
import { formatPlaybackTime } from '../../services/time-utils';
import { PlaylistSummary } from '../../_shared/models/playlist';
import { ViewConfigService } from '../../services/view-config';
import { ViewControlsComponent } from '../view-controls/view-controls';
import { PlaylistSearchComponent } from '../shared/playlist-search/playlist-search';
import { albumArtworkUrl, playlistCoverUrl, ARTWORK_SIZE } from '../../services/artwork-url';

@Component({
  selector: 'app-playlist-browser',
  standalone: true,
  imports: [LucideDynamicIcon, ViewControlsComponent, PlaylistSearchComponent],
  templateUrl: './playlist-browser.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './playlist-browser.css',
})
export class PlaylistBrowserComponent implements OnInit {
  private playlistsService = inject(PlaylistsService);
  private router = inject(Router);
  private configService = inject(ViewConfigService);

  playlists = computed(() => this.playlistsService.playlists());

  viewConfig = computed(() => this.configService.getConfig('playlist-browser')());

  loading = signal(true);
  failedArtwork = signal<Set<string>>(new Set());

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
    if (this.playlistsService.playlistsLoaded()) {
      this.loading.set(false);
      return;
    }

    this.loading.set(true);
    try {
      await this.playlistsService.ensurePlaylistsLoaded();
    } finally {
      this.loading.set(false);
    }
  }

  async createPlaylist(): Promise<void> {
    const name = prompt('Playlist name');
    if (!name) return;
    const playlist = await this.playlistsService.createPlaylist(name);
    this.router.navigate(['/library/playlist', playlist.id]);
  }

  openPlaylist(playlist: PlaylistSummary): void {
    this.router.navigate(['/library/playlist', playlist.id]);
  }

  readonly formatDuration = formatPlaybackTime;

  getArtworkUrl(playlist: PlaylistSummary, index: number, size?: number): string {
    if (playlist.has_custom_cover) {
      return playlistCoverUrl(playlist.id, size ?? ARTWORK_SIZE.CARD);
    }
    const albumId = playlist.cover_album_ids?.[index];
    if (!albumId) return '';
    return albumArtworkUrl(albumId, size ?? ARTWORK_SIZE.MEDIUM);
  }

  onArtworkError(url: string): void {
    this.failedArtwork.update((set) => {
      const next = new Set(set);
      next.add(url);
      return next;
    });
  }

  hasArtworkFailed(url: string): boolean {
    return this.failedArtwork().has(url);
  }

  getLayout(): 'grid' | 'list' {
    return this.viewConfig().layout ?? 'grid';
  }
}
