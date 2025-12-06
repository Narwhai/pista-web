import { Song } from "./song";

export interface Album {
  name: string;
  artist: string;
  year: number;
  songs: Song[];
}
