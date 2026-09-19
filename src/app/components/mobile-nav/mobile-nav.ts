import { Component, inject, input, output, signal, ChangeDetectionStrategy } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { LucideDynamicIcon } from '@lucide/angular';

interface MobileNavTab {
  id: string;
  label: string;
  icon: string;
  /** Navigation target; absent for the Search tab, which opens an overlay. */
  path?: string;
  /** URL prefixes that mark this tab as active. */
  matchPrefixes: string[];
}

/**
 * Bottom navigation bar for the mobile shell (< md). Search is a pseudo-tab
 * that opens a full-screen overlay instead of navigating.
 */
@Component({
  selector: 'app-mobile-nav',
  standalone: true,
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './mobile-nav.html',
})
export class MobileNavComponent {
  private readonly router = inject(Router);

  /** Whether the search overlay is currently open (highlights the Search tab). */
  readonly searchActive = input(false);

  /** Emitted when the user taps the Search tab. */
  readonly searchClick = output();

  protected readonly currentUrl = signal(this.router.url);

  protected readonly tabs: MobileNavTab[] = [
    { id: 'home', label: 'Home', icon: 'house', path: '/home', matchPrefixes: ['/home'] },
    {
      id: 'albums',
      label: 'Albums',
      icon: 'turntable',
      path: '/library/albums',
      matchPrefixes: ['/library/albums'],
    },
    {
      id: 'songs',
      label: 'Songs',
      icon: 'list-music',
      path: '/library/songs',
      matchPrefixes: ['/library/songs'],
    },
    {
      id: 'playlists',
      label: 'Playlists',
      icon: 'cassette-tape',
      path: '/library/playlists',
      matchPrefixes: ['/library/playlists', '/library/playlist'],
    },
    { id: 'search', label: 'Search', icon: 'search', matchPrefixes: [] },
  ];

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        this.currentUrl.set(event.urlAfterRedirects);
      });
  }

  protected onTabClick(tab: MobileNavTab): void {
    if (!tab.path) {
      this.searchClick.emit();
      return;
    }

    this.router.navigate([tab.path]);
  }

  protected isTabActive(tab: MobileNavTab): boolean {
    if (!tab.path) {
      return this.searchActive();
    }

    const url = this.currentUrl();
    return tab.matchPrefixes.some((prefix) => url === prefix || url.startsWith(`${prefix}/`));
  }
}
