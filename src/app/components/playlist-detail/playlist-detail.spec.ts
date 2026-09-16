import { type CdkDragDrop } from '@angular/cdk/drag-drop';
import { Component, input, output, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { Artist } from '../../_shared/models/artist';
import { Playlist } from '../../_shared/models/playlist';
import { Song } from '../../_shared/models/song';
import { AudioService } from '../../services/audio';
import { BreakpointService } from '../../services/breakpoint';
import { LibraryService } from '../../services/library';
import { PlaylistsService } from '../../services/playlists';
import { provideLucideIcons } from '../../testing/provide-icons';
import { TracklistColumn } from '../shared/tracklist/tracklist';
import { AlbumTracklistComponent } from '../shared/album-tracklist/album-tracklist';
import { PlaylistDetailComponent } from './playlist-detail';

@Component({
  selector: 'app-album-tracklist',
  standalone: true,
  template: `
    @if (showPlayButton() && songs().length > 0) {
      <button type="button" (click)="playAlbum.emit(songs())">{{ playLabel() }}</button>
    }
  `,
})
class AlbumTracklistStubComponent {
  readonly albumName = input<string | undefined>();
  readonly artists = input<Artist[]>([]);
  readonly songs = input<Song[]>([]);
  readonly columns = input<TracklistColumn[]>([]);
  readonly coverImageUrl = input<string | null>(null);
  readonly artworkMode = input<'single' | 'grid'>('single');
  readonly showHeader = input(true);
  readonly showTrackCount = input(true);
  readonly showDuration = input(true);
  readonly showPlayButton = input(true);
  readonly playLabel = input('');
  readonly navigateOnClick = input(true);
  readonly dragDropEnabled = input(false);
  readonly dragDropData = input<Song[]>([]);
  readonly disableSorting = input(false);
  readonly useRowIndexForTrackNumber = input(false);

  readonly dragDrop = output<CdkDragDrop<Song[]>>();
  readonly playAlbum = output<Song[]>();
  readonly songDoubleClick = output<Song>();
}

class PlaylistsServiceStub {
  readonly getPlaylist = vi.fn(async () => playlist);
}

class AudioServiceStub {
  readonly startSource = vi.fn(async () => undefined);
}

class BreakpointServiceStub {
  readonly isCoarsePointer = signal(false);
}

class LibraryServiceStub {
  readonly songs = signal<Song[]>([]);
}

describe('PlaylistDetailComponent', () => {
  let fixture: ComponentFixture<PlaylistDetailComponent>;
  let audio: AudioServiceStub;

  beforeEach(async () => {
    audio = new AudioServiceStub();

    await TestBed.configureTestingModule({
      imports: [PlaylistDetailComponent],
      providers: [
        provideLucideIcons(),
        { provide: PlaylistsService, useValue: new PlaylistsServiceStub() },
        { provide: AudioService, useValue: audio },
        { provide: BreakpointService, useValue: new BreakpointServiceStub() },
        { provide: LibraryService, useValue: new LibraryServiceStub() },
        { provide: Router, useValue: { navigate: vi.fn() } },
      ],
    })
      .overrideComponent(PlaylistDetailComponent, {
        remove: { imports: [AlbumTracklistComponent] },
        add: { imports: [AlbumTracklistStubComponent] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PlaylistDetailComponent);
    fixture.componentRef.setInput('id', '1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('starts the playlist from the track-count Play Playlist control without a duplicate top Play button', async () => {
    const playPlaylistButton = findButtonWithText('Play Playlist');
    if (playPlaylistButton === undefined) {
      throw new Error('Play Playlist button is unavailable.');
    }
    expect(findButtonWithText('Play')).toBeUndefined();

    playPlaylistButton.click();
    await fixture.whenStable();

    expect(audio.startSource).toHaveBeenCalledWith([song], song, {
      sourceKind: 'playlist',
      sourceId: playlist.id,
      sourceDisplay: playlist.name,
    });
  });

  function findButtonWithText(text: string): HTMLButtonElement | undefined {
    const root: HTMLElement = fixture.nativeElement;
    return Array.from(root.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === text,
    );
  }
});

const song: Song = {
  id: 1,
  path: '/music/example.mp3',
  title: 'Example Song',
  album_id: 1,
  album: 'Example Album',
  primary_artists: [{ id: 1, name: 'Example Artist' }],
  featured_artists: [],
  year: 2026,
  genre: 'Test',
  track_number: 1,
  duration: 180,
  created_at: '2026-01-01T00:00:00Z',
};

const playlist: Playlist = {
  id: 1,
  name: 'Example Playlist',
  items: [{ position: 1, song }],
  item_count: 1,
  duration: 180,
  has_custom_cover: false,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};
