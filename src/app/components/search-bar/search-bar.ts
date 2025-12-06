import { Component } from '@angular/core';
import { LibraryService } from '../../services/library';

@Component({
  selector: 'app-search-bar',
  standalone: true,
  templateUrl: './search-bar.html',
  styleUrl: './search-bar.css'
})
export class SearchBarComponent {
  constructor(private library: LibraryService) { }

  onSearch(event: Event) {
    const input = event.target as HTMLInputElement;
    this.library.search(input.value);
  }
}
