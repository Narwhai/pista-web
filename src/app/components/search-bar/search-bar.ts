import { Component, inject } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';
import { LibraryService } from '../../services/library';

@Component({
  selector: 'app-search-bar',
  standalone: true,
  imports: [LucideAngularModule],
  templateUrl: './search-bar.html',
  styleUrl: './search-bar.css',
})
export class SearchBarComponent {
  private library = inject(LibraryService);

  onSearch(event: Event) {
    const input = event.target as HTMLInputElement;
    this.library.search(input.value);
  }
}
