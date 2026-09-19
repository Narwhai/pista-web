import { Component, ChangeDetectionStrategy } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-library-layout',
  standalone: true,
  imports: [RouterOutlet],
  templateUrl: './library-layout.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './library-layout.css',
})
export class LibraryLayoutComponent {}
