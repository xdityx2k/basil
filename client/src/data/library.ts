// The records in the crate. The recordings are free for anyone to use, and each one says who made it.
import library from './library.json';

export interface Song {
  id: string;
  name: string;
  by?: string;
  /** How long the recording is. */
  seconds: number;
  /** A beat is short, and goes round this many times. */
  rounds?: number;
}
export interface Album {
  id: string;
  name: string;
  by: string;
  kind: string;
  /** The colours the room takes from the cover: far away, and near the player. */
  room: string[];
  songs: Song[];
}
export const ALBUMS: Album[] = library;
export const albumOf = (id: string) => ALBUMS.find((a) => a.id === id) ?? ALBUMS[0]!;
export const lengthOf = (song: Song) => song.seconds * (song.rounds ?? 1);
