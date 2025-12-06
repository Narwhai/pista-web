import { Component, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LibraryService } from '../../../services/library';
import { ViewConfigService } from '../../../services/view-config';
import { AudioService } from '../../../services/audio';
import ColorThief from 'colorthief';
import { Album } from '../../../_shared/models/album';
import { Song } from '../../../_shared/models/song';

interface ArtistGroup {
  name: string;
  albums: Album[];
  sortKey: string; // Used for sorting (artist_sort)
}

@Component({
  selector: 'app-data-table',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './data-table.html',
  styleUrl: './data-table.css'
})
export class DataTableComponent {

  // TODO: switch to using these
  readonly #library = inject(LibraryService);
  readonly #config = inject(ViewConfigService);
  readonly #audio = inject(AudioService);

  // TODO: move this to a service so it's reusable
  // Hierarchical grouping: Artist -> Album -> Songs
  artistGroups = computed(() => {
    const songs = this.library.songs();
    const groupBy = this.config.groupBy();

    if (groupBy === 'none') {
      return []; // This will be handled by the separate sortedSongs computed
    }

    // Group by Album Artist -> Album
    if (groupBy === 'album_artist') {
      const artistMap = new Map<string, Map<string, Song[]>>();

      songs.forEach(song => {
        // Use album_artist for grouping (falls back to artist if not set)
        const albumArtist = song.album_artist || song.artist || 'Unknown Artist';
        const album = song.album || 'Unknown Album';

        if (!artistMap.has(albumArtist)) {
          artistMap.set(albumArtist, new Map());
        }

        const albumMap = artistMap.get(albumArtist)!;
        if (!albumMap.has(album)) {
          albumMap.set(album, []);
        }

        albumMap.get(album)!.push(song);
      });

      // Convert to structured format and sort
      const artistGroups: ArtistGroup[] = [];

      artistMap.forEach((albumMap, albumArtistName) => {
        const albums: Album[] = [];

        albumMap.forEach((songs, albumName) => {
          // Sort songs by track number
          const sortedSongs = songs.sort((a, b) => a.track_number - b.track_number);

          albums.push({
            name: albumName,
            artist: albumArtistName,
            year: songs[0]?.year || 0,
            songs: sortedSongs
          });
        });

        // Sort albums by year
        albums.sort((a, b) => a.year - b.year);

        // Get artist_sort for this album artist (from first song)
        const firstSong = albums[0]?.songs[0];
        const artistSort = firstSong?.artist_sort || albumArtistName;

        artistGroups.push({
          name: albumArtistName,
          albums: albums,
          sortKey: artistSort
        });
      });

      // Sort artists by artist_sort
      artistGroups.sort((a, b) => a.sortKey!.localeCompare(b.sortKey!));

      return artistGroups;
    } else if (groupBy === 'album') {
      // Group by Album (flat list of albums)
      const albumMap = new Map<string, Song[]>();

      songs.forEach(song => {
        // Create unique key for album (Name + Artist) to handle same album name by different artists
        const albumName = song.album || 'Unknown Album';
        const albumArtist = song.album_artist || song.artist || 'Unknown Artist';
        const key = `${albumName}|${albumArtist}`;

        if (!albumMap.has(key)) {
          albumMap.set(key, []);
        }
        albumMap.get(key)!.push(song);
      });

      const albums: Album[] = [];

      albumMap.forEach((songs) => {
        // Sort songs by track number
        const sortedSongs = songs.sort((a, b) => a.track_number - b.track_number);
        const firstSong = sortedSongs[0];

        albums.push({
          name: firstSong.album || 'Unknown Album',
          artist: firstSong.album_artist || firstSong.artist || 'Unknown Artist',
          year: firstSong.year || 0,
          songs: sortedSongs
        });
      });

      // Sort albums by name
      albums.sort((a, b) => a.name.localeCompare(b.name));

      // Return single group containing all albums
      return [{
        name: 'All Albums',
        albums: albums,
        sortKey: 'All Albums'
      }];
    } else if (groupBy === 'year') {
      // Group by Year
      const yearMap = new Map<number, Map<string, Song[]>>();

      songs.forEach(song => {
        const year = song.year || 0;
        // Create unique key for album (Name + Artist)
        const albumName = song.album || 'Unknown Album';
        const albumArtist = song.album_artist || song.artist || 'Unknown Artist';
        const key = `${albumName}|${albumArtist}`;

        if (!yearMap.has(year)) {
          yearMap.set(year, new Map());
        }
        const albumMap = yearMap.get(year)!;

        if (!albumMap.has(key)) {
          albumMap.set(key, []);
        }
        albumMap.get(key)!.push(song);
      });

      const yearGroups: ArtistGroup[] = [];

      yearMap.forEach((albumMap, year) => {
        const albums: Album[] = [];

        albumMap.forEach((songs) => {
          // Sort songs by track number
          const sortedSongs = songs.sort((a, b) => a.track_number - b.track_number);
          const firstSong = sortedSongs[0];

          albums.push({
            name: firstSong.album || 'Unknown Album',
            artist: firstSong.album_artist || firstSong.artist || 'Unknown Artist',
            year: firstSong.year || 0,
            songs: sortedSongs
          });
        });

        // Sort albums within year by Artist then Name
        albums.sort((a, b) => {
          const artistCompare = a.artist.localeCompare(b.artist);
          if (artistCompare !== 0) return artistCompare;
          return a.name.localeCompare(b.name);
        });

        yearGroups.push({
          name: year === 0 ? 'Unknown Year' : year.toString(),
          albums: albums,
          sortKey: year.toString() // We'll sort manually below
        });
      });

      // Sort years descending (newest first)
      yearGroups.sort((a, b) => {
        if (a.name === 'Unknown Year') return 1; // Put unknown at the end
        if (b.name === 'Unknown Year') return -1;
        return Number(b.name) - Number(a.name);
      });

      return yearGroups;
    }

    return [];
  });

  // Flat sorted list for non-grouped view
  sortedSongs = computed(() => {
    if (this.config.groupBy() !== 'none') {
      return [];
    }
    return this.getSortedSongs(this.library.songs());
  });

  constructor(
    public library: LibraryService,
    public config: ViewConfigService,
    public audio: AudioService
  ) { }

  private getSortedSongs(songs: Song[]): Song[] {
    const sorted = [...songs];
    const sortBy = this.config.sortBy();

    return sorted.sort((a, b) => {
      // Primary sort by selected field
      let comparison = 0;

      if (sortBy === 'album_artist') {
        // Sort by: album_artist → album → track_number
        const artistA = a.album_artist || a.artist || '';
        const artistB = b.album_artist || b.artist || '';
        comparison = artistA.localeCompare(artistB);

        if (comparison === 0) {
          // Same artist, sort by album
          const albumA = a.album || '';
          const albumB = b.album || '';
          comparison = albumA.localeCompare(albumB);

          if (comparison === 0) {
            // Same album, sort by track number
            return a.track_number - b.track_number;
          }
        }
      } else if (sortBy === 'album') {
        // Sort by: album → track_number
        const albumA = a.album || '';
        const albumB = b.album || '';
        comparison = albumA.localeCompare(albumB);

        if (comparison === 0) {
          return a.track_number - b.track_number;
        }
      } else if (sortBy === 'year') {
        // Sort by: year → album_artist → album → track_number
        comparison = a.year - b.year;

        if (comparison === 0) {
          const artistA = a.album_artist || a.artist || '';
          const artistB = b.album_artist || b.artist || '';
          comparison = artistA.localeCompare(artistB);

          if (comparison === 0) {
            const albumA = a.album || '';
            const albumB = b.album || '';
            comparison = albumA.localeCompare(albumB);

            if (comparison === 0) {
              return a.track_number - b.track_number;
            }
          }
        }
      } else if (sortBy === 'title') {
        // Sort by: title only
        const titleA = a.title || '';
        const titleB = b.title || '';
        comparison = titleA.localeCompare(titleB);
      }

      return comparison;
    });
  }

  playSong(song: Song) {
    let playlist: Song[] = [];

    if (this.config.groupBy() === 'none') {
      playlist = this.sortedSongs();
    } else {
      // Flatten the artist groups to create a linear playlist
      playlist = this.artistGroups().flatMap(group =>
        group.albums.flatMap(album => album.songs)
      );
    }

    this.audio.playSong(song, playlist);
  }

  getAlbumArtworkUrl(albumArtist: string, albumName: string): string {
    const params = new URLSearchParams({
      album_artist: albumArtist,
      album: albumName
    });
    return `http://localhost:8080/api/album-artwork?${params.toString()}`;
  }

  formatDuration(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  // Dynamic Background Logic
  albumStyles = new Map<string, { [key: string]: string }>();

  onImageLoad(event: Event, album: Album) {
    console.log('onImageLoad:');
    // const img = event.target as HTMLImageElement;
    //
    // // Ensure image is loaded and has data
    // if (!img.complete || !img.naturalWidth) return;
    //
    // try {
    //   const colorThief = new ColorThief();
    //   // Get palette of 3 colors
    //   const palette = colorThief.getPalette(img, 3);
    //
    //   if (palette && palette.length >= 3) {
    //     const key = `${album.artist}|${album.name}`;
    //
    //     // Boost saturation for more vibrant colors
    //     const boostSaturation = (rgb: number[]): string => {
    //       const r = rgb[0] / 255;
    //       const g = rgb[1] / 255;
    //       const b = rgb[2] / 255;
    //
    //       const max = Math.max(r, g, b);
    //       const min = Math.min(r, g, b);
    //       let h = 0, s = 0, l = (max + min) / 2;
    //
    //       if (max !== min) {
    //         const d = max - min;
    //         s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    //
    //         switch (max) {
    //           case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
    //           case g: h = ((b - r) / d + 2) / 6; break;
    //           case b: h = ((r - g) / d + 4) / 6; break;
    //         }
    //       }
    //
    //       // Boost saturation by 30%
    //       s = Math.min(1, s * 1.3);
    //
    //       // Convert back to RGB
    //       const hue2rgb = (p: number, q: number, t: number) => {
    //         if (t < 0) t += 1;
    //         if (t > 1) t -= 1;
    //         if (t < 1 / 6) return p + (q - p) * 6 * t;
    //         if (t < 1 / 2) return q;
    //         if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    //         return p;
    //       };
    //
    //       let newR, newG, newB;
    //       if (s === 0) {
    //         newR = newG = newB = l;
    //       } else {
    //         const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    //         const p = 2 * l - q;
    //         newR = hue2rgb(p, q, h + 1 / 3);
    //         newG = hue2rgb(p, q, h);
    //         newB = hue2rgb(p, q, h - 1 / 3);
    //       }
    //
    //       return `${Math.round(newR * 255)}, ${Math.round(newG * 255)}, ${Math.round(newB * 255)}`;
    //     };
    //
    //     const c1 = boostSaturation(palette[0]);
    //     const c2 = boostSaturation(palette[1]);
    //     const c3 = boostSaturation(palette[2]);
    //
    //     // Convert primary color to hex for background fallback
    //     const [r, g, b] = c1.split(', ').map(Number);
    //     const toHex = (n: number) => n.toString(16).padStart(2, '0');
    //     const hexColor = `#${toHex(r)}${toHex(g)}${toHex(b)}`;
    //
    //     this.albumStyles.set(key, {
    //       '--gradient-color-1': c1,
    //       '--gradient-color-2': c2,
    //       '--gradient-color-3': c3,
    //       '--bg-color': hexColor,
    //       '--border-color': `rgba(${c1}, 0.4)`
    //     });
    //   }
    // } catch (e) {
    //   console.warn('Error extracting color', e);
    // }
  }

  getAlbumStyle(album: Album): { [key: string]: string } {
    const key = `${album.artist}|${album.name}`;
    return this.albumStyles.get(key) || {};
  }

  getArtistsString(albumArtist: string, artists: Array<string>): string {
    let filteredList = artists.filter(x => !albumArtist.includes(x));
    return filteredList.join(', ');
  }
}
