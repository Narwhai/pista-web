import { Component, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';

import { SearchBarComponent } from '../search-bar/search-bar';
import { ThemeService } from '../../services/theme';
import { LucideDynamicIcon } from '@lucide/angular';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [SearchBarComponent, LucideDynamicIcon],
  templateUrl: './sidebar.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './sidebar.css',
})
export class SidebarComponent {
  private router = inject(Router);
  private themeService = inject(ThemeService);

  isCollapsed = signal(false);
  currentUrl = signal(this.router.url);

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

  navigateTo(path: string): void {
    this.router.navigate([path]);
  }

  toggleCollapse(): void {
    this.isCollapsed.update((collapsed) => !collapsed);
  }

  toggleTheme(): void {
    this.themeService.toggleTheme();
  }

  isDarkMode(): boolean {
    return this.themeService.isDark();
  }

  onSearchClick(): void {
    if (this.isCollapsed()) {
      this.isCollapsed.set(false);
    }
  }

  isActive(path: string): boolean {
    const url = this.currentUrl();
    return url === path || url.startsWith(`${path}/`);
  }

  isActiveExact(path: string): boolean {
    return this.currentUrl() === path;
  }
}
