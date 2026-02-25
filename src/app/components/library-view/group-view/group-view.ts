import { Component, computed, inject } from '@angular/core';

import { LibraryService } from '../../../services/library';
import { ViewConfigService } from '../../../services/view-config';
import { AudioService } from '../../../services/audio';
import { Song } from '../../../_shared/models/song';

interface Group {
  name: string;
  songs: Song[];
}

@Component({
  selector: 'app-group-view',
  standalone: true,
  imports: [],
  templateUrl: './group-view.html',
  styleUrl: './group-view.css',
})
export class GroupViewComponent {
  library = inject(LibraryService);
  config = inject(ViewConfigService);
  audio = inject(AudioService);

  groups = computed(() => {
    if (this.config.viewMode() !== 'album') {
      return [];
    }

    const songs = this.library.songs();
    const groupBy = this.config.groupBy();

    const groupsMap = new Map<string, Song[]>();

    songs.forEach((song) => {
      const key = (song as any)[groupBy] || 'Unknown';
      if (!groupsMap.has(key)) {
        groupsMap.set(key, []);
      }
      groupsMap.get(key)!.push(song);
    });

    const result: Group[] = [];
    groupsMap.forEach((songs, name) => {
      result.push({ name, songs });
    });

    return result.sort((a, b) => a.name.localeCompare(b.name));
  });

  playSong(song: Song) {
    this.audio.playSong(song);
  }
}
