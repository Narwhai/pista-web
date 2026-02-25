import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-library-layout',
  standalone: true,
  imports: [RouterOutlet],
  templateUrl: './library-layout.html',
  styleUrl: './library-layout.css',
})
export class LibraryLayoutComponent {}
