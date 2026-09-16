import { Component, inject, OnInit, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';

import { PlayHistoryService } from '../../services/play-history';
import { AudioService } from '../../services/audio';
import { TracklistComponent } from '../shared/tracklist/tracklist';
import { AlbumCardComponent } from '../shared/album-card/album-card';
import { Song } from '../../_shared/models/song';
import { QueueSessionsComponent } from '../queue-sessions/queue-sessions';
import { ActiveSessionCardComponent } from '../active-session-card/active-session-card';
import { FeatureFlagsService } from '../../services/feature-flags';
import { Album } from '../../_shared/models/album';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    RouterLink,
    LucideAngularModule,
    TracklistComponent,
    AlbumCardComponent,
    QueueSessionsComponent,
    ActiveSessionCardComponent,
  ],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class HomeComponent implements OnInit {
  private playHistory = inject(PlayHistoryService);
  private audio = inject(AudioService);
  protected readonly flags = inject(FeatureFlagsService);

  readonly recentSongEntries = computed(() => this.playHistory.recentSongs());
  readonly recentAlbumEntries = computed(() => this.playHistory.recentAlbums());

  /** Songs extracted from recent entries, for the tracklist. */
  readonly recentSongs = computed<Song[]>(() => this.recentSongEntries().map((e) => e.song));

  /** Albums extracted from recent album entries. */
  readonly recentAlbums = computed<Album[]>(() => this.recentAlbumEntries().map((e) => e.album));

  ngOnInit(): void {
    void this.playHistory.loadRecentSongs(5);
    void this.playHistory.loadRecentAlbums(5);
  }

  playSong(song: Song): void {
    const songs = this.recentSongs();
    const sourceSongs = songs.length > 0 ? songs : [song];
    void this.audio.startSource(sourceSongs, song, {
      sourceKind: 'history',
      sourceDisplay: 'Recently played',
    });
  }
}
