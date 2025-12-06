import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ViewConfigService, GroupBy, SortBy } from '../../services/view-config';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-view-controls',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './view-controls.html',
  styleUrl: './view-controls.css'
})
export class ViewControlsComponent {
  constructor(public config: ViewConfigService) { }

  onGroupChange(event: Event) {
    const select = event.target as HTMLSelectElement;
    this.config.setGroupBy(select.value as GroupBy);
  }

  onSortChange(event: Event) {
    const select = event.target as HTMLSelectElement;
    this.config.setSortBy(select.value as SortBy);
  }

  setViewMode(mode: 'table' | 'album') {
    console.log('mode: ', mode);
    if (mode === 'table') {
      this.config.setGroupBy('none');
    } else {
      this.config.setGroupBy(this.config.lastGroupBy());
    }
  }
}
