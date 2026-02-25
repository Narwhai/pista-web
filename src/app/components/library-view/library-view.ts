import { Component } from '@angular/core';

import { DataTableComponent } from './data-table/data-table';

@Component({
  selector: 'app-library-view',
  standalone: true,
  imports: [DataTableComponent],
  templateUrl: './library-view.html',
  styleUrl: './library-view.css',
})
export class LibraryViewComponent {}
