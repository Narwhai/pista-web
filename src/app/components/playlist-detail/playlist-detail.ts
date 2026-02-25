import { Component, effect, inject, input, signal, computed, HostListener } from '@angular/core';
import { Router } from '@angular/router';
import { CdkDragDrop, moveItemInArray } from '@angular/cdk/drag-drop';
import { LucideAngularModule } from 'lucide-angular';

import { PlaylistsService } from '../../services/playlists';
import { Playlist } from '../../_shared/models/playlist';
import { Song } from '../../_shared/models/song';
import { AudioService } from '../../services/audio';
import { LibraryService } from '../../services/library';
import { AlbumTracklistComponent } from '../shared/album-tracklist/album-tracklist';

@Component({
  selector: 'app-playlist-detail',
  standalone: true,
  imports: [LucideAngularModule, AlbumTracklistComponent],
  templateUrl: './playlist-detail.html',
  styleUrl: './playlist-detail.css',
})
export class PlaylistDetailComponent {
  private playlistsService = inject(PlaylistsService);
  private router = inject(Router);
  private audio = inject(AudioService);
  private library = inject(LibraryService);

  id = input.required<string>();

  playlist = signal<Playlist | null>(null);
  loading = signal(true);
  error = signal<string | null>(null);
  quickAddMode = signal(false);
  filter = signal('');

  constructor() {
    effect(() => {
      const id = this.id();
      if (id) {
        this.loadPlaylist();
      }
    });
  }

  @HostListener('window:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      this.undo();
    }
  }

  async loadPlaylist(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const playlistId = parseInt(this.id(), 10);
      const playlist = await this.playlistsService.getPlaylist(playlistId);
      this.playlist.set(playlist);
    } catch (err) {
      console.error('Failed to load playlist', err);
      this.error.set('Failed to load playlist');
    } finally {
      this.loading.set(false);
    }
  }

  songs = computed(() => (this.playlist()?.items ?? []).map((item) => item.song));

  playlistDuration = computed(() => this.playlist()?.duration ?? 0);

  async playPlaylist(): Promise<void> {
    const songs = this.songs();
    if (songs.length === 0) return;
    this.audio.playSong(songs[0], songs);
  }

  playSong(song: Song): void {
    const songs = this.songs();
    if (!song || songs.length === 0) return;
    this.audio.playSong(song, songs);
  }

  formatDuration(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  formatArtists(artists: Song['primary_artists']): string {
    return (artists ?? []).map((artist) => artist.name).join(', ');
  }

  toggleQuickAdd(): void {
    this.quickAddMode.update((value) => !value);
  }

  getAlbumArtworkUrl(albumId: number): string {
    return `http://localhost:8080/api/album-artwork/${albumId}`;
  }

  async removeSong(song: Song): Promise<void> {
    const playlist = this.playlist();
    if (!playlist) return;
    const updated = await this.playlistsService.removeSong(playlist.id, song.id);
    this.playlist.set(updated);
  }

  async addSong(song: Song): Promise<void> {
    const playlist = this.playlist();
    if (!playlist) return;
    const updated = await this.playlistsService.addSongs(playlist.id, [song.id]);
    this.playlist.set(updated);
  }

  async renamePlaylist(name: string): Promise<void> {
    const playlist = this.playlist();
    if (!playlist) return;
    const updated = await this.playlistsService.renamePlaylist(playlist.id, name);
    this.playlist.set(updated);
  }

  async undo(): Promise<void> {
    const playlist = this.playlist();
    if (!playlist) return;
    try {
      const updated = await this.playlistsService.undoPlaylist(playlist.id);
      this.playlist.set(updated);
    } catch (err) {
      console.error('Failed to undo playlist action', err);
    }
  }

  async drop(event: CdkDragDrop<Song[]>): Promise<void> {
    const playlist = this.playlist();
    if (!playlist) return;

    const items = [...playlist.items];
    moveItemInArray(items, event.previousIndex, event.currentIndex);

    const songIds = items.map((item) => item.song.id);
    try {
      const updated = await this.playlistsService.reorderPlaylist(playlist.id, songIds);
      this.playlist.set(updated);
    } catch (err) {
      console.error('Failed to reorder playlist', err);
    }
  }

  quickAddResults = computed(() => {
    const query = this.filter().toLowerCase();
    const songs = this.library.songs();
    if (!query) return songs;
    return songs.filter((song) => {
      const title = song.title?.toLowerCase() ?? '';
      const album = song.album?.toLowerCase() ?? '';
      const artists = song.primary_artists?.map((a) => a.name.toLowerCase()).join(' ') ?? '';
      return title.includes(query) || album.includes(query) || artists.includes(query);
    });
  });

  onFilterChange(value: string): void {
    this.filter.set(value);
  }

  goBack(): void {
    this.router.navigate(['/library/playlists']);
  }
}
