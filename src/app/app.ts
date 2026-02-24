import { Component, OnInit } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { PlayerBarComponent } from './components/player-bar/player-bar';
import { SidebarComponent } from './components/sidebar/sidebar';
import { ThemeService } from './services/theme';


@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    PlayerBarComponent,
    RouterOutlet,
    SidebarComponent
  ],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class AppComponent implements OnInit {
  title = 'web-music-player';

  constructor(private readonly themeService: ThemeService) {}

  ngOnInit(): void {
    // Theme is automatically applied by the service's effect
  }
}
