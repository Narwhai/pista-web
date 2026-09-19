import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';

import { LastfmService } from '../../services/lastfm';

/**
 * Landing page for the Last.fm web-auth flow. Last.fm redirects here with an
 * authorized ?token=, which is exchanged for a session key by the backend.
 */
@Component({
  selector: 'app-lastfm-callback',
  standalone: true,
  imports: [LucideDynamicIcon, RouterLink],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './lastfm-callback.html',
})
export class LastfmCallbackComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly lastfmService = inject(LastfmService);

  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.completeAuth();
  }

  private async completeAuth(): Promise<void> {
    const token = this.route.snapshot.queryParamMap.get('token');
    if (!token) {
      this.error.set('Missing authorization token.');
      return;
    }

    try {
      await this.lastfmService.connect(token);
      void this.router.navigate(['/settings']);
    } catch {
      this.error.set('Last.fm authorization failed. Please try again.');
    }
  }
}
