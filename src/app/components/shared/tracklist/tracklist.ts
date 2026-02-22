import { Component, EventEmitter, inject, Input, Output } from '@angular/core';
import { Router } from '@angular/router';
import { Song } from '../../../_shared/models/song';
import { AudioService } from '../../../services/audio';
import { SongTitleComponent } from '../song-title/song-title';

export type TracklistColumn = 'duration' | 'format' | 'producers' | 'engineers' | 'composers' | 'lyricists';

@Component({
  selector: 'app-tracklist',
  standalone: true,
  imports: [SongTitleComponent],
  templateUrl: './tracklist.html',
  styleUrl: './tracklist.css'
})
export class TracklistComponent {
  @Input() songs: Song[] = [];
  @Input() columns: TracklistColumn[] = ['duration', 'format', 'producers', 'engineers', 'composers', 'lyricists'];
  @Input() showHeader = true;
  @Input() showTrackNumber = true;

  @Output() songClick = new EventEmitter<Song>();
  @Output() songDoubleClick = new EventEmitter<Song>();

  audio = inject(AudioService);
  private router = inject(Router);

  /**
   * Formats duration from seconds to m:ss format
   */
  formatDuration(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  /**
   * Extracts file format from path
   */
  getFileFormat(path: string): string {
    if (!path) return 'Unknown';
    const ext = path.split('.').pop()?.toUpperCase();
    return ext || 'Unknown';
  }

  /**
   * Checks if a column is enabled
   */
  hasColumn(column: TracklistColumn): boolean {
    return this.columns.includes(column);
  }

  /**
   * Checks if any song has data for a given role column
   */
  hasRoleData(role: 'producers' | 'engineers' | 'composers' | 'lyricists'): boolean {
    return this.songs.some(song => song[role] && song[role].length > 0);
  }

  /**
   * Handles row click
   */
  onRowClick(song: Song): void {
    this.songClick.emit(song);
  }

  /**
   * Handles row double-click
   */
  onRowDoubleClick(song: Song): void {
    this.songDoubleClick.emit(song);
  }

  /**
   * Navigates to artist page
   */
  navigateToArtist(artistName: string, event: Event): void {
    event.stopPropagation();
    this.router.navigate(['/artist', artistName]);
  }

  /**
   * Checks if the given song is currently playing
   */
  isCurrentSong(song: Song): boolean {
    const current = this.audio.currentSong();
    return current?.id === song.id;
  }
}
