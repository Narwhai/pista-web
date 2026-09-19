import { Component, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { PlayerBarComponent } from './components/player-bar/player-bar';
import { SidebarComponent } from './components/sidebar/sidebar';
import { MobileTopBarComponent } from './components/mobile-top-bar/mobile-top-bar';
import { MobileNavComponent } from './components/mobile-nav/mobile-nav';
import { MobileSearchComponent } from './components/mobile-search/mobile-search';
import { MiniPlayerComponent } from './components/mini-player/mini-player';
import { NowPlayingComponent } from './components/now-playing/now-playing';
import { AppearanceService } from './services/appearance';
import { AudioService } from './services/audio';
import { BreakpointService } from './services/breakpoint';
import { LastfmService } from './services/lastfm';
import { ThemeService } from './services/theme';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    MiniPlayerComponent,
    MobileNavComponent,
    MobileSearchComponent,
    MobileTopBarComponent,
    NowPlayingComponent,
    PlayerBarComponent,
    RouterOutlet,
    SidebarComponent,
  ],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './app.css',
})
export class AppComponent {
  title = 'web-music-player';

  protected readonly breakpoint = inject(BreakpointService);

  /** Whether the mobile full-screen search overlay is open. */
  protected readonly mobileSearchOpen = signal(false);

  /** Whether the mobile now-playing sheet is expanded. */
  protected readonly nowPlayingOpen = signal(false);

  private readonly themeService = inject(ThemeService);
  private readonly appearanceService = inject(AppearanceService);
  private readonly lastfmService = inject(LastfmService);
  private readonly audioService = inject(AudioService);

  constructor() {
    void this.lastfmService.loadStatus();
    void this.audioService.restoreActiveQueue().catch((error: unknown) => {
      console.error('Failed to restore active queue', error);
    });
  }
}
