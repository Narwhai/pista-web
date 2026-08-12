import { DestroyRef, Injectable, WritableSignal, inject, signal } from '@angular/core';
import { BreakpointObserver } from '@angular/cdk/layout';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

/** Matches viewports below the Tailwind `md` breakpoint (768 px) — i.e. phones. */
export const MOBILE_MEDIA_QUERY = '(max-width: 767.98px)';

/** Matches devices whose primary pointer is coarse (touchscreens). */
export const COARSE_POINTER_MEDIA_QUERY = '(pointer: coarse)';

/**
 * Central source of truth for responsive/touch state. Shell layouts switch
 * between the desktop and mobile shells at the `md` breakpoint.
 */
@Injectable({
  providedIn: 'root',
})
export class BreakpointService {
  private readonly breakpointObserver = inject(BreakpointObserver);
  private readonly destroyRef = inject(DestroyRef);

  /** Whether the viewport is below the `md` breakpoint (phones). */
  readonly isMobile = signal(false);

  /** Whether the primary pointer is coarse (touch input). */
  readonly isCoarsePointer = signal(false);

  constructor() {
    this.observe(MOBILE_MEDIA_QUERY, this.isMobile);
    this.observe(COARSE_POINTER_MEDIA_QUERY, this.isCoarsePointer);
  }

  private observe(query: string, target: WritableSignal<boolean>): void {
    this.breakpointObserver
      .observe(query)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((state) => target.set(state.matches));
  }
}
