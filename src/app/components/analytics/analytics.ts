import { ChangeDetectionStrategy, Component } from '@angular/core';

import { TempoDistributionComponent } from '../shared/tempo-distribution/tempo-distribution';

@Component({
  selector: 'app-analytics',
  standalone: true,
  imports: [TempoDistributionComponent],
  templateUrl: './analytics.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnalyticsComponent {}
