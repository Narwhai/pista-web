import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ViewConfigService } from '../../services/view-config';
import { DataTableComponent } from './data-table/data-table';
import { GroupViewComponent } from './group-view/group-view';

@Component({
  selector: 'app-library-view',
  standalone: true,
  imports: [CommonModule, DataTableComponent, GroupViewComponent],
  templateUrl: './library-view.html',
  styleUrl: './library-view.css'
})
export class LibraryViewComponent {
  constructor(public config: ViewConfigService) { }
}
