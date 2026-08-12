import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';

import { ThemeService } from '../../services/theme';

/**
 * Slim top bar shown only in the mobile shell (< md). Carries the app
 * wordmark plus global controls that don't fit in the bottom navigation.
 */
@Component({
  selector: 'app-mobile-top-bar',
  standalone: true,
  imports: [LucideAngularModule],
  templateUrl: './mobile-top-bar.html',
})
export class MobileTopBarComponent {
  private readonly router = inject(Router);
  private readonly themeService = inject(ThemeService);

  protected toggleTheme(): void {
    this.themeService.toggleTheme();
  }

  protected isDarkMode(): boolean {
    return this.themeService.isDark();
  }

  protected navigateToSettings(): void {
    this.router.navigate(['/settings']);
  }
}
