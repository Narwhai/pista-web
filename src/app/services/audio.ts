import { Injectable, signal } from '@angular/core';
import { Song } from '../_shared/models/song';

@Injectable({
  providedIn: 'root',
})
export class AudioService {
  private audio = new Audio();

  currentSong = signal<Song | null>(null);
  playlist = signal<Song[]>([]);
  isPlaying = signal(false);
  currentTime = signal(0);
  duration = signal(0);
  volume = signal(1);

  constructor() {
    this.audio.addEventListener('timeupdate', () => {
      this.currentTime.set(this.audio.currentTime);
    });
    this.audio.addEventListener('loadedmetadata', () => {
      this.duration.set(this.audio.duration);
    });
    this.audio.addEventListener('ended', () => {
      this.next();
    });
  }

  playSong(song: Song, playlist: Song[] = []) {
    this.currentSong.set(song);
    if (playlist.length > 0) {
      this.playlist.set(playlist);
    }
    this.audio.src = `http://localhost:8080/api/stream/${song.id}`;
    this.audio.load();
    this.play();
  }

  next() {
    const current = this.currentSong();
    const list = this.playlist();
    if (!current || list.length === 0) return;

    const index = list.findIndex((s) => s.id === current.id);
    if (index !== -1 && index < list.length - 1) {
      this.playSong(list[index + 1], list);
    } else {
      // End of playlist
      this.isPlaying.set(false);
    }
  }

  previous() {
    // If playing for more than 3 seconds, restart
    if (this.currentTime() > 3) {
      this.seek(0);
      return;
    }

    const current = this.currentSong();
    const list = this.playlist();
    if (!current || list.length === 0) return;

    const index = list.findIndex((s) => s.id === current.id);
    if (index > 0) {
      this.playSong(list[index - 1], list);
    } else {
      // Start of playlist, just restart
      this.seek(0);
    }
  }

  play() {
    this.audio.play();
    this.isPlaying.set(true);
  }

  pause() {
    this.audio.pause();
    this.isPlaying.set(false);
  }

  togglePlay() {
    if (this.isPlaying()) {
      this.pause();
    } else {
      this.play();
    }
  }

  seek(time: number) {
    this.audio.currentTime = time;
  }

  setVolume(vol: number) {
    this.audio.volume = vol;
    this.volume.set(vol);
  }
}
