import { Component, inject } from '@angular/core';

import { ViewConfigService, GroupBy, SortBy, GroupSortBy, ViewMode } from '../../services/view-config';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-view-controls',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './view-controls.html',
  styleUrl: './view-controls.css'
})
export class ViewControlsComponent {
  config = inject(ViewConfigService);


  onGroupChange(event: Event) {
    const select = event.target as HTMLSelectElement;
    this.config.setGroupBy(select.value as GroupBy);
  }

  onSortChange(event: Event) {
    const select = event.target as HTMLSelectElement;
    this.config.setSortBy(select.value as SortBy);
  }

  onGroupSortChange(event: Event) {
    const select = event.target as HTMLSelectElement;
    this.config.setGroupSortBy(select.value as GroupSortBy);
  }

  setViewMode(mode: ViewMode) {
    this.config.setViewMode(mode);
  }
}
