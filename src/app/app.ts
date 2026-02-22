import { Component, inject, OnInit } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { PlayerBarComponent } from './components/player-bar/player-bar';
import { SearchBarComponent } from './components/search-bar/search-bar';
import { ViewControlsComponent } from './components/view-controls/view-controls';
import { ThemeService } from './services/theme';


@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    PlayerBarComponent,
    SearchBarComponent,
    ViewControlsComponent,
    RouterOutlet
  ],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class AppComponent implements OnInit {
  title = 'web-music-player';
  private router = inject(Router);
  themeService = inject(ThemeService);

  ngOnInit(): void {
    // Theme is automatically applied by the service's effect
  }

  toggleTheme(): void {
    this.themeService.toggleTheme();
  }

  goHome(): void {
    this.router.navigate(['/']);
  }
}
