import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { PlayerBarComponent } from './components/player-bar/player-bar';
import { SidebarComponent } from './components/sidebar/sidebar';
import { AppearanceService } from './services/appearance';
import { LastfmService } from './services/lastfm';
import { ThemeService } from './services/theme';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [PlayerBarComponent, RouterOutlet, SidebarComponent],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class AppComponent {
  title = 'web-music-player';

  private readonly themeService = inject(ThemeService);
  private readonly appearanceService = inject(AppearanceService);
  private readonly lastfmService = inject(LastfmService);

  constructor() {
    void this.lastfmService.loadStatus();
  }
}
