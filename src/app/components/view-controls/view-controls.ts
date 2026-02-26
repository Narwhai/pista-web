import { Component, inject, input, output, computed, Signal, effect } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';

import {
  ViewConfigService,
  ViewConfig,
  ViewLevel,
  ViewLayout,
  GROUP_BY_LABELS,
  SORT_BY_LABELS,
  SORT_DIRECTION_LABELS,
} from '../../services/view-config';

@Component({
  selector: 'app-view-controls',
  standalone: true,
  imports: [FormsModule, LucideAngularModule],
  templateUrl: './view-controls.html',
  styleUrl: './view-controls.css',
})
export class ViewControlsComponent {
  private configService = inject(ViewConfigService);

  // Required inputs
  viewId = input.required<string>();

  // Optional inputs with defaults
  level = input<ViewLevel>('album');
  showLevelToggle = input(true);
  showGroupBy = input(true);
  showSortBy = input(true);
  showLayoutToggle = input(false);
  groupByOptions = input<string[] | undefined>(undefined);
  sortByOptions = input<string[] | undefined>(undefined);

  // Outputs
  configChange = output<ViewConfig>();
  levelChange = output<ViewLevel>();
  groupByChange = output<string>();
  sortByChange = output<string>();
  sortDirectionChange = output<'asc' | 'desc'>();
  groupSortDirectionChange = output<'asc' | 'desc'>();
  layoutChange = output<ViewLayout>();

  // Internal state signal for this view instance
  protected config: Signal<ViewConfig>;

  // Computed options based on level
  protected availableGroupByOptions = computed(() => {
    const options = this.groupByOptions();
    if (options) return options;
    return this.configService.getGroupByOptions(this.config().level);
  });

  protected groupByValue = computed(() => {
    const options = this.availableGroupByOptions();
    const current = this.config().groupBy;
    if (options.includes(current)) return current;
    return options.includes('none') ? 'none' : options[0];
  });

  protected availableSortByOptions = computed(() => {
    const options = this.sortByOptions();
    if (options) return options;
    return this.configService.getSortByOptions(this.config().level);
  });

  // Expose labels
  protected groupByLabels = GROUP_BY_LABELS;
  protected sortByLabels = SORT_BY_LABELS;
  protected sortDirectionLabels = SORT_DIRECTION_LABELS;

  constructor() {
    // Initialize config signal for this viewId
    this.config = computed(() => {
      const viewId = this.viewId();
      return this.configService.getConfig(viewId)();
    });

    // Watch for level input changes and sync
    effect(() => {
      const viewId = this.viewId();
      const level = this.level();
      const currentConfig = this.config();

      // Only set level if it's different from current
      if (currentConfig.level !== level) {
        this.configService.setLevel(viewId, level);
      }
    });

    // Emit config changes
    effect(() => {
      const currentConfig = this.config();
      this.configChange.emit(currentConfig);
    });

    effect(() => {
      const viewId = this.viewId();
      const current = this.config().groupBy;
      const normalized = this.groupByValue();
      if (current !== normalized) {
        this.configService.setGroupBy(viewId, normalized);
        this.groupByChange.emit(normalized);
      }
    });
  }

  protected onLayoutChange(layout: ViewLayout): void {
    const viewId = this.viewId();
    this.configService.setLayout(viewId, layout);
    this.layoutChange.emit(layout);
  }

  protected onLevelChange(newLevel: ViewLevel): void {
    const viewId = this.viewId();
    this.configService.setLevel(viewId, newLevel);
    this.levelChange.emit(newLevel);
  }

  protected onGroupByChange(event: Event): void {
    const select = event.target as HTMLSelectElement;
    const value = select.value;
    const viewId = this.viewId();
    this.configService.setGroupBy(viewId, value);
    this.groupByChange.emit(value);
  }

  protected onGroupByValueChange(value: string): void {
    const viewId = this.viewId();
    this.configService.setGroupBy(viewId, value);
    this.groupByChange.emit(value);
  }

  protected onSortByChange(event: Event): void {
    const select = event.target as HTMLSelectElement;
    const value = select.value;
    const viewId = this.viewId();
    this.configService.setSortBy(viewId, value);
    this.sortByChange.emit(value);
  }

  protected onSortByValueChange(value: string): void {
    const viewId = this.viewId();
    this.configService.setSortBy(viewId, value);
    this.sortByChange.emit(value);
  }

  protected onSortDirectionChange(event: Event): void {
    const select = event.target as HTMLSelectElement;
    const value = select.value as 'asc' | 'desc';
    const viewId = this.viewId();
    this.configService.setSortDirection(viewId, value);
    this.sortDirectionChange.emit(value);
  }

  protected onGroupSortToggle(event: Event): void {
    const input = event.target as HTMLInputElement;
    const value = input.checked ? 'asc' : 'desc';
    const viewId = this.viewId();
    this.configService.setGroupSortDirection(viewId, value);
    this.groupSortDirectionChange.emit(value);
  }
}
