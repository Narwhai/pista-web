import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface BpmStatus {
  total: number;
  analyzed: number;
  pending: number;
  from_tags: number;
  from_aubio: number;
  manual: number;
  analyzing: boolean;
  aubio_available: boolean;
  progress_analyzed?: number;
  progress_pending?: number;
  progress_failed?: number;
}

export type BpmDistribution = Record<string, number>;

export interface SongBpmResponse {
  id: number;
  bpm: number | null;
  bpm_source: 'manual' | 'aubio' | 'tag' | null;
}

@Injectable({
  providedIn: 'root',
})
export class BpmService {
  private http = inject(HttpClient);
  private readonly apiUrl = 'http://localhost:8080/api';
  private pollHandle: ReturnType<typeof setTimeout> | null = null;

  readonly status = signal<BpmStatus | null>(null);
  readonly distribution = signal<BpmDistribution>({});
  readonly loading = signal(false);
  readonly starting = signal(false);
  readonly error = signal<string | null>(null);

  constructor() {
    // refreshStatus() calls refreshDistribution() internally
    void this.refreshStatus();
  }

  async refreshStatus(): Promise<void> {
    this.loading.set(true);
    try {
      const status = await firstValueFrom(this.http.get<BpmStatus>(`${this.apiUrl}/bpm/status`));
      this.status.set(status);
      this.error.set(null);

      if (status.analyzing) {
        this.ensurePolling();
      } else {
        this.stopPolling();
      }

      void this.refreshDistribution();
    } catch (error) {
      console.error('Failed to fetch BPM status', error);
      this.error.set('Failed to fetch BPM status');
      this.stopPolling();
    } finally {
      this.loading.set(false);
    }
  }

  async startAnalysis(): Promise<boolean> {
    this.starting.set(true);
    try {
      await firstValueFrom(this.http.post(`${this.apiUrl}/bpm/analyze`, {}));
      this.error.set(null);
      await this.refreshStatus();
      this.ensurePolling();
      return true;
    } catch (error) {
      console.error('Failed to start BPM analysis', error);
      this.error.set('Failed to start BPM analysis');
      return false;
    } finally {
      this.starting.set(false);
    }
  }

  async setSongBpm(songId: number, bpm: number | null): Promise<void> {
    await firstValueFrom(this.http.patch(`${this.apiUrl}/songs/${songId}/bpm`, { bpm }));
    await this.refreshStatus();
  }

  async analyzeSong(songId: number): Promise<SongBpmResponse> {
    const result = await firstValueFrom(
      this.http.post<SongBpmResponse>(`${this.apiUrl}/songs/${songId}/bpm/analyze`, {}),
    );
    await this.refreshStatus();
    return result;
  }

  private ensurePolling(): void {
    if (this.pollHandle !== null) {
      return;
    }

    const poll = async () => {
      this.pollHandle = null;
      await this.refreshStatus();
      if (this.status()?.analyzing) {
        this.pollHandle = setTimeout(poll, 2000);
      }
    };

    this.pollHandle = setTimeout(poll, 2000);
  }

  private stopPolling(): void {
    if (this.pollHandle === null) {
      return;
    }

    clearTimeout(this.pollHandle);
    this.pollHandle = null;
  }

  async refreshDistribution(): Promise<void> {
    try {
      const distribution = await firstValueFrom(
        this.http.get<BpmDistribution>(`${this.apiUrl}/bpm/distribution`),
      );
      this.distribution.set(distribution ?? {});
    } catch (error) {
      console.error('Failed to fetch BPM distribution', error);
    }
  }
}
