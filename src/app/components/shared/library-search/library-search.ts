import { Component, inject, signal, viewChild, ElementRef } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';
import { LibraryService } from '../../../services/library';

@Component({
  selector: 'app-library-search',
  standalone: true,
  imports: [LucideAngularModule],
  templateUrl: './library-search.html',
  styleUrl: './library-search.css',
  host: {
    class: 'block w-full md:w-auto',
  },
})
export class LibrarySearchComponent {
  private library = inject(LibraryService);

  protected readonly query = signal('');
  private readonly inputRef = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  onSearch(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.query.set(input.value);
    this.library.search(input.value);
  }

  clear(): void {
    this.query.set('');
    const el = this.inputRef();
    if (el) {
      el.nativeElement.value = '';
    }
    this.library.search('');
  }
}
