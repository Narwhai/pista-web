import { Injectable, signal } from '@angular/core';

/**
 * Frontend-only feature flags.
 *
 * Flags never change backend behavior: every API route stays registered and
 * functional. A disabled flag only removes the related UI and prevents the
 * frontend from issuing that feature's API calls.
 */
@Injectable({
  providedIn: 'root',
})
export class FeatureFlagsService {
  /**
   * Multi-queue support: named saved queues, the Main queue designation,
   * switching between queues, and the full Listening Sessions browser.
   *
   * When false, the app runs in single-session mode: one active listening
   * queue at a time. Starting a new source discards the previous draft, the
   * home page shows the simplified active-session card, and only
   * active-queue API calls are made.
   *
   * Flip to true to re-enable the full multi-queue feature.
   */
  readonly multiQueues = signal(false);
}
