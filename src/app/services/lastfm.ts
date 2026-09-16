import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { knownDuration } from './time-utils';

export interface LastfmStatus {
  configured: boolean;
  connected: boolean;
  enabled: boolean;
  username: string;
}

/**
 * The minimum track duration Last.fm accepts, in seconds
 * (tracks must be strictly longer than 30 s).
 */
export const MIN_SCROBBLE_DURATION_SECONDS = 30;

/**
 * The point in playback at which a track may be scrobbled, per Last.fm rules:
 * half the duration or 4 minutes, whichever comes first.
 * Returns null for unknown catalog durations and tracks Last.fm rejects (≤ 30 s).
 */
export function scrobbleThresholdSeconds(duration: number | null): number | null {
  if (
    duration === null ||
    knownDuration(duration) === null ||
    duration <= MIN_SCROBBLE_DURATION_SECONDS
  ) {
    return null;
  }
  return Math.min(duration / 2, 240);
}

@Injectable({
  providedIn: 'root',
})
export class LastfmService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = 'http://localhost:8080/api';

  /** Connection state, null until loaded from the backend. */
  readonly status = signal<LastfmStatus | null>(null);

  /** Whether now-playing/scrobble calls should be sent. */
  readonly active = computed(() => {
    const s = this.status();
    return s !== null && s.configured && s.connected && s.enabled;
  });

  async loadStatus(): Promise<void> {
    try {
      const status = await firstValueFrom(
        this.http.get<LastfmStatus>(`${this.apiUrl}/lastfm/status`),
      );
      this.status.set(status);
    } catch (error) {
      console.error('Failed to load last.fm status', error);
    }
  }

  /** Builds the Last.fm authorization URL redirecting back to this app's callback route. */
  async getAuthUrl(): Promise<string> {
    const callback = `${window.location.origin}/lastfm/callback`;
    const res = await firstValueFrom(
      this.http.get<{ url: string }>(`${this.apiUrl}/lastfm/auth-url`, {
        params: { callback },
      }),
    );
    return res.url;
  }

  /** Exchanges an authorized token (from the callback route) for a session. */
  async connect(token: string): Promise<void> {
    await firstValueFrom(this.http.post(`${this.apiUrl}/lastfm/auth`, { token }));
    await this.loadStatus();
  }

  async disconnect(): Promise<void> {
    await firstValueFrom(this.http.delete(`${this.apiUrl}/lastfm/auth`));
    await this.loadStatus();
  }

  /** Enables/disables scrobbling via the settings endpoint. */
  async setEnabled(enabled: boolean): Promise<void> {
    await firstValueFrom(
      this.http.put(`${this.apiUrl}/settings/lastfm_enabled`, {
        value: enabled ? 'true' : 'false',
      }),
    );
    await this.loadStatus();
  }

  /** Fire-and-forget now-playing update for the given song. */
  nowPlaying(songId: number): void {
    if (!this.active()) return;
    void firstValueFrom(
      this.http.post(`${this.apiUrl}/lastfm/now-playing`, { song_id: songId }),
    ).catch((error) => console.error('Failed to update last.fm now playing', error));
  }

  /**
   * Fire-and-forget scrobble for the given song.
   * playedAt is the playback start time (unix seconds).
   */
  scrobble(songId: number, playedAt: number): void {
    if (!this.active()) return;
    void firstValueFrom(
      this.http.post(`${this.apiUrl}/lastfm/scrobble`, {
        song_id: songId,
        played_at: playedAt,
      }),
    ).catch((error) => console.error('Failed to queue last.fm scrobble', error));
  }
}
