import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { PlayerBarComponent } from './components/player-bar/player-bar';
import { SearchBarComponent } from './components/search-bar/search-bar';
import { ViewControlsComponent } from './components/view-controls/view-controls';
import { LibraryViewComponent } from './components/library-view/library-view';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    PlayerBarComponent,
    SearchBarComponent,
    ViewControlsComponent,
    LibraryViewComponent,
    RouterOutlet
  ],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class AppComponent {
  title = 'web-music-player';
}
