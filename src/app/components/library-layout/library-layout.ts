import { Component, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';

import { SearchBarComponent } from '../search-bar/search-bar';

@Component({
  selector: 'app-library-layout',
  standalone: true,
  imports: [RouterOutlet, SearchBarComponent],
  templateUrl: './library-layout.html',
  styleUrl: './library-layout.css'
})
export class LibraryLayoutComponent {
  private router = inject(Router);

  navigateTo(path: string): void {
    this.router.navigate([path]);
  }
}
