import { Component, inject, OnInit, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';

import { PlayHistoryService } from '../../services/play-history';
import { AudioService } from '../../services/audio';
import { TracklistComponent } from '../shared/tracklist/tracklist';
import { AlbumCardComponent } from '../shared/album-card/album-card';
import { Song } from '../../_shared/models/song';
import { Album } from '../../_shared/models/album';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink, LucideAngularModule, TracklistComponent, AlbumCardComponent],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class HomeComponent implements OnInit {
  private playHistory = inject(PlayHistoryService);
  private audio = inject(AudioService);

  readonly recentSongEntries = computed(() => this.playHistory.recentSongs());
  readonly recentAlbumEntries = computed(() => this.playHistory.recentAlbums());

  /** Songs extracted from recent entries, for the tracklist. */
  readonly recentSongs = computed<Song[]>(() =>
    this.recentSongEntries().map((e) => e.song),
  );

  /** Albums extracted from recent album entries. */
  readonly recentAlbums = computed<Album[]>(() =>
    this.recentAlbumEntries().map((e) => e.album),
  );

  ngOnInit(): void {
    void this.playHistory.loadRecentSongs(5);
    void this.playHistory.loadRecentAlbums(5);
  }

  playSong(song: Song): void {
    // Play the selected song; set the recent songs list as the queue
    const queue = this.recentSongs();
    this.audio.playSong(song, queue.length > 0 ? queue : [song]);
  }
}
