import { Injectable, signal, effect } from '@angular/core';

export type Theme = 'light' | 'dark';

@Injectable({
  providedIn: 'root'
})
export class ThemeService {
  private readonly STORAGE_KEY = 'app-theme';
  
  // Initialize theme from localStorage or default to light
  theme = signal<Theme>(this.getStoredTheme());
  
  isDark = () => this.theme() === 'dark';
  
  constructor() {
    // Apply theme when it changes
    effect(() => {
      this.applyTheme(this.theme());
    });
  }
  
  private getStoredTheme(): Theme {
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem(this.STORAGE_KEY);
      if (stored === 'light' || stored === 'dark') {
        return stored;
      }
    }
    // Default to light theme
    return 'light';
  }
  
  private applyTheme(theme: Theme): void {
    if (typeof document !== 'undefined') {
      const html = document.documentElement;
      html.setAttribute('data-theme', theme);
      localStorage.setItem(this.STORAGE_KEY, theme);
    }
  }
  
  toggleTheme(): void {
    const newTheme = this.theme() === 'light' ? 'dark' : 'light';
    this.theme.set(newTheme);
  }
  
  setTheme(theme: Theme): void {
    this.theme.set(theme);
  }
}
