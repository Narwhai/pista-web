import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { LibraryService } from '../../services/library';

@Component({
  selector: 'app-search-bar',
  standalone: true,
  imports: [LucideDynamicIcon],
  templateUrl: './search-bar.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './search-bar.css',
})
export class SearchBarComponent {
  private library = inject(LibraryService);

  onSearch(event: Event) {
    const input = event.target as HTMLInputElement;
    this.library.search(input.value);
  }
}
