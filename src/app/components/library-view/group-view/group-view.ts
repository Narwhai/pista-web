import { Component, computed, inject, ChangeDetectionStrategy } from '@angular/core';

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
  changeDetection: ChangeDetectionStrategy.Eager,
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

    type GroupableSongKey = keyof Pick<Song, 'album' | 'year' | 'genre'>;

    songs.forEach((song) => {
      const key = groupBy as GroupableSongKey;
      const value = song[key];
      const label =
        value === undefined || value === null || value === '' ? 'Unknown' : String(value);
      if (!groupsMap.has(label)) {
        groupsMap.set(label, []);
      }
      groupsMap.get(label)!.push(song);
    });

    const result: Group[] = [];
    groupsMap.forEach((songs, name) => {
      result.push({ name, songs });
    });

    return result.sort((a, b) => a.name.localeCompare(b.name));
  });

  playSong(song: Song): void {
    void this.audio.startSource([song], song, {
      sourceKind: 'library',
      sourceDisplay: 'Library',
    });
  }
}
