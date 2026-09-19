import {
  Component,
  computed,
  inject,
  OnInit,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { Router } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';

import { LastfmService } from '../../services/lastfm';
import { SettingsService } from '../../services/settings';
import { ThemeService, THEME_FAMILIES, ThemeFamilyId, ThemeMode } from '../../services/theme';
import { AppearanceService } from '../../services/appearance';
import { LibraryService } from '../../services/library';
import { BpmService } from '../../services/bpm';
import { DirectoryPickerComponent } from './directory-picker/directory-picker';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [LucideDynamicIcon, DirectoryPickerComponent],
  templateUrl: './settings.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './settings.css',
})
export class SettingsComponent implements OnInit {
  private readonly settingsService = inject(SettingsService);
  private readonly themeService = inject(ThemeService);
  private readonly appearanceService = inject(AppearanceService);
  private readonly libraryService = inject(LibraryService);
  private readonly bpmService = inject(BpmService);
  private readonly lastfmService = inject(LastfmService);
  private readonly router = inject(Router);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly scanPath = signal('');
  readonly scanStatus = signal<'idle' | 'scanning' | 'done'>('idle');

  // BPM analysis state
  readonly bpmStatus = this.bpmService.status;
  readonly bpmAnalysisStarting = this.bpmService.starting;
  readonly bpmError = this.bpmService.error;
  readonly bpmCoverageLabel = computed(() => {
    const status = this.bpmStatus();
    if (!status || status.total === 0) {
      return 'No BPM data yet';
    }
    return `${status.analyzed}/${status.total} songs with BPM`;
  });

  readonly themeFamilies = THEME_FAMILIES;
  readonly themeFamily = computed(() => this.themeService.family());
  readonly themeMode = computed(() => this.themeService.mode());
  readonly appearance = computed(() => this.appearanceService.prefs());

  // Last.fm scrobbling state
  readonly lastfmStatus = this.lastfmService.status;
  readonly lastfmApiKey = signal('');
  readonly lastfmApiSecret = signal('');
  readonly lastfmSaving = signal(false);
  readonly lastfmConnecting = signal(false);
  readonly lastfmError = signal<string | null>(null);

  readonly defaultVolume = signal('80');
  readonly musicPaths = signal<string[]>([]);
  readonly newPath = signal('');
  readonly showDirectoryPicker = signal(false);

  async ngOnInit(): Promise<void> {
    await this.settingsService.loadSettings();
    this.applyLoadedSettings();
    this.loading.set(false);
  }

  private applyLoadedSettings(): void {
    const s = this.settingsService.settings();

    if (s['defaultVolume']) {
      this.defaultVolume.set(s['defaultVolume']);
    }

    if (s['musicPaths']) {
      try {
        const paths = JSON.parse(s['musicPaths']);
        if (Array.isArray(paths)) {
          this.musicPaths.set(paths);
        }
      } catch {
        // ignore parse errors
      }
    }

    // The API key is not sensitive and prefills the form; the secret comes
    // back masked and is write-only, so the secret field stays empty.
    if (s['lastfm_api_key']) {
      this.lastfmApiKey.set(s['lastfm_api_key']);
    }
  }

  // ── Theme & Appearance ──────────────────────────────────

  selectTheme(family: ThemeFamilyId, mode: ThemeMode): void {
    this.themeService.select(family, mode);
    void this.settingsService.set('theme', JSON.stringify({ family, mode }));
  }

  onRadiusChange(event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.appearanceService.setRadius(parseFloat(event.target.value));
    }
  }

  onBorderChange(event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.appearanceService.setBorder(parseFloat(event.target.value));
    }
  }

  onDepthChange(event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.appearanceService.setDepth(event.target.checked);
    }
  }

  onNoiseChange(event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.appearanceService.setNoise(event.target.checked);
    }
  }

  resetAppearance(): void {
    this.appearanceService.reset();
  }

  formatRem(value: number): string {
    return `${parseFloat(value.toFixed(3))}rem`;
  }

  formatPx(value: number): string {
    return `${parseFloat(value.toFixed(2))}px`;
  }

  // ── Playback ────────────────────────────────────────────

  onVolumeChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.defaultVolume.set(input.value);
  }

  async saveVolume(): Promise<void> {
    await this.settingsService.set('defaultVolume', this.defaultVolume());
  }

  // ── Library / Scan Paths ────────────────────────────────

  openDirectoryPicker(): void {
    this.showDirectoryPicker.set(true);
  }

  closeDirectoryPicker(): void {
    this.showDirectoryPicker.set(false);
  }

  async onDirectorySelected(path: string): Promise<void> {
    this.showDirectoryPicker.set(false);

    // Don't add duplicates
    if (this.musicPaths().includes(path)) return;

    const paths = [...this.musicPaths(), path];
    this.musicPaths.set(paths);
    await this.settingsService.set('musicPaths', JSON.stringify(paths));
  }

  async addPath(): Promise<void> {
    const path = this.newPath().trim();
    if (!path) return;
    if (this.musicPaths().includes(path)) return;

    const paths = [...this.musicPaths(), path];
    this.musicPaths.set(paths);
    this.newPath.set('');
    await this.settingsService.set('musicPaths', JSON.stringify(paths));
  }

  async removePath(index: number): Promise<void> {
    const paths = this.musicPaths().filter((_, i) => i !== index);
    this.musicPaths.set(paths);
    await this.settingsService.set('musicPaths', JSON.stringify(paths));
  }

  async scanAll(): Promise<void> {
    const paths = this.musicPaths();
    if (paths.length === 0) return;

    this.scanStatus.set('scanning');
    try {
      for (const path of paths) {
        await this.libraryService.scanLibrary(path);
      }
      this.scanStatus.set('done');
      setTimeout(() => this.scanStatus.set('idle'), 3000);
    } catch {
      this.scanStatus.set('idle');
    }
  }

  async scanSinglePath(path: string): Promise<void> {
    this.scanStatus.set('scanning');
    try {
      await this.libraryService.scanLibrary(path);
      this.scanStatus.set('done');
      setTimeout(() => this.scanStatus.set('idle'), 3000);
    } catch {
      this.scanStatus.set('idle');
    }
  }

  goBack(): void {
    this.router.navigate(['/library/albums']);
  }

  getVolumePercent(): string {
    return `${this.defaultVolume()}%`;
  }

  // ── Last.fm ─────────────────────────────────────────────

  onLastfmApiKeyInput(event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.lastfmApiKey.set(event.target.value);
    }
  }

  onLastfmApiSecretInput(event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.lastfmApiSecret.set(event.target.value);
    }
  }

  async saveLastfmCredentials(): Promise<void> {
    const apiKey = this.lastfmApiKey().trim();
    const apiSecret = this.lastfmApiSecret().trim();
    if (!apiKey || !apiSecret) return;
    this.lastfmSaving.set(true);
    this.lastfmError.set(null);
    try {
      await this.settingsService.setMany({
        lastfm_api_key: apiKey,
        lastfm_api_secret: apiSecret,
      });
      // Session keys belong to the previous API credentials — drop the
      // connection so the user re-authorizes against the new ones.
      if (this.lastfmStatus()?.connected) {
        await this.lastfmService.disconnect();
      }
      await this.lastfmService.loadStatus();
      this.lastfmApiSecret.set('');
    } catch {
      this.lastfmError.set('Failed to save Last.fm credentials.');
    } finally {
      this.lastfmSaving.set(false);
    }
  }

  async connectLastfm(): Promise<void> {
    this.lastfmConnecting.set(true);
    this.lastfmError.set(null);
    try {
      // Redirects to last.fm; returns via the /lastfm/callback route.
      window.location.href = await this.lastfmService.getAuthUrl();
    } catch {
      this.lastfmError.set('Could not start Last.fm authorization. Check your API credentials.');
      this.lastfmConnecting.set(false);
    }
  }

  async disconnectLastfm(): Promise<void> {
    this.lastfmError.set(null);
    try {
      await this.lastfmService.disconnect();
    } catch {
      this.lastfmError.set('Failed to disconnect Last.fm.');
    }
  }

  async setLastfmEnabled(enabled: boolean): Promise<void> {
    this.lastfmError.set(null);
    try {
      await this.lastfmService.setEnabled(enabled);
    } catch {
      this.lastfmError.set('Failed to update scrobbling setting.');
    }
  }

  // ── BPM Analysis ────────────────────────────────────────

  async startBpmAnalysis(): Promise<void> {
    const started = await this.bpmService.startAnalysis();
    if (started) {
      await this.bpmService.refreshStatus();
    }
  }
}
