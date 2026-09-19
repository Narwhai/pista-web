import { HttpClient } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  inject,
  signal,
  viewChild,
  ChangeDetectionStrategy,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { formatPlaybackTime } from '../app/services/time-utils';
import { runMediaChecks, SpikeTrack, TrackResult } from './media-checks';

interface ToolCapability {
  available: boolean;
  reason: string;
}

interface SpikeConfig {
  auto_run: boolean;
  platform: string;
  tracks: SpikeTrack[];
  ffprobe: ToolCapability;
  aubio: ToolCapability;
}

@Component({
  selector: 'app-media-spike',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './media-spike.html',
})
export class MediaSpike implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly player = viewChild.required<ElementRef<HTMLAudioElement>>('player');
  private readonly cancellation = new AbortController();

  protected readonly config = signal<SpikeConfig | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly status = signal('Loading packaged Angular assets and test manifest…');
  protected readonly running = signal(false);
  protected readonly results = signal<TrackResult[]>([]);
  protected readonly formatDuration = formatPlaybackTime;

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => {
      this.cancellation.abort();
      this.player().nativeElement.pause();
    });
    void this.initialize();
  }

  private async initialize(): Promise<void> {
    try {
      const config = await firstValueFrom(this.http.get<SpikeConfig>('/spike/config'));
      if (!Array.isArray(config.tracks) || config.tracks.length === 0) {
        throw new Error('No explicit media fixtures were provided by the native launcher.');
      }
      this.config.set(config);
      this.status.set('Ready. No library database, queues, scans, or Last.fm requests are used.');
      if (config.auto_run) await this.runChecks();
    } catch (error: unknown) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected async playTrack(track: SpikeTrack): Promise<void> {
    const audio = this.player().nativeElement;
    audio.src = track.url;
    audio.load();
    try {
      await audio.play();
      this.status.set(`Manual playback: ${track.name}`);
    } catch (error: unknown) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected async runChecks(): Promise<void> {
    const config = this.config();
    if (config === null || this.running() || this.results().length > 0) return;
    this.running.set(true);
    this.error.set(null);
    try {
      const results = await runMediaChecks(
        this.player().nativeElement,
        config.tracks,
        (message) => this.status.set(message),
        this.cancellation.signal,
      );
      this.results.set(results);
      await firstValueFrom(
        this.http.post('/spike/report', { user_agent: navigator.userAgent, results }),
      );
      this.status.set(
        'Checks finished; the launcher writes the evidence file. Failures are not format support.',
      );
    } catch (error: unknown) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.running.set(false);
    }
  }
}
