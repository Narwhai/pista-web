import { Injectable, computed, effect, signal } from '@angular/core';

export type ThemeFamilyId = 'flexoki' | 'catppuccin' | 'solarized';
export type ThemeMode = 'light' | 'dark' | 'auto';

export interface ThemeVariant {
  id: string;
  label: string;
  dark: boolean;
  preview: { base: string; primary: string; accent: string };
}

export interface ThemeFamily {
  id: ThemeFamilyId;
  label: string;
  light: ThemeVariant;
  dark: ThemeVariant;
}

export interface ThemeSelection {
  family: ThemeFamilyId;
  mode: ThemeMode;
}

export const THEME_FAMILIES: readonly ThemeFamily[] = [
  {
    id: 'flexoki',
    label: 'Flexoki',
    light: {
      id: 'flexoki-light',
      label: 'Light',
      dark: false,
      preview: { base: '#f2f0e5', primary: '#24837b', accent: '#a02f6f' },
    },
    dark: {
      id: 'flexoki-dark',
      label: 'Dark',
      dark: true,
      preview: { base: '#282726', primary: '#3aa99f', accent: '#ce5d97' },
    },
  },
  {
    id: 'catppuccin',
    label: 'Catppuccin',
    light: {
      id: 'catppuccin-latte',
      label: 'Latte',
      dark: false,
      preview: { base: '#e6e9ef', primary: '#179299', accent: '#ea76cb' },
    },
    dark: {
      id: 'catppuccin-mocha',
      label: 'Mocha',
      dark: true,
      preview: { base: '#1e1e2e', primary: '#94e2d5', accent: '#f5c2e7' },
    },
  },
  {
    id: 'solarized',
    label: 'Solarized',
    light: {
      id: 'solarized-light',
      label: 'Light',
      dark: false,
      preview: { base: '#eee8d5', primary: '#2aa198', accent: '#d33682' },
    },
    dark: {
      id: 'solarized-dark',
      label: 'Dark',
      dark: true,
      preview: { base: '#073642', primary: '#2aa198', accent: '#d33682' },
    },
  },
];

const STORAGE_KEY = 'app-theme';
const DEFAULT_SELECTION: ThemeSelection = { family: 'flexoki', mode: 'light' };
const THEME_MODES: readonly ThemeMode[] = ['light', 'dark', 'auto'];

function isThemeFamilyId(value: unknown): value is ThemeFamilyId {
  return THEME_FAMILIES.some((family) => family.id === value);
}

function isThemeMode(value: unknown): value is ThemeMode {
  return typeof value === 'string' && (THEME_MODES as readonly string[]).includes(value);
}

function isThemeSelection(value: unknown): value is ThemeSelection {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return isThemeFamilyId(candidate['family']) && isThemeMode(candidate['mode']);
}

@Injectable({
  providedIn: 'root',
})
export class ThemeService {
  readonly families = THEME_FAMILIES;

  private readonly storedSelection = this.readStoredSelection();

  readonly family = signal<ThemeFamilyId>(this.storedSelection.family);
  readonly mode = signal<ThemeMode>(this.storedSelection.mode);

  /** Tracks the OS-level color scheme for `auto` mode. */
  readonly systemDark = signal<boolean>(this.readSystemDark());

  readonly resolvedTheme = computed<ThemeVariant>(() => {
    const family = this.getFamily(this.family());
    const mode = this.mode();
    const dark = mode === 'auto' ? this.systemDark() : mode === 'dark';
    return dark ? family.dark : family.light;
  });

  readonly isDark = computed(() => this.resolvedTheme().dark);

  constructor() {
    this.watchSystemDark();

    // Apply theme when it changes
    effect(() => {
      const theme = this.resolvedTheme();
      this.applyTheme(theme);
      this.storeSelection({ family: this.family(), mode: this.mode() });
    });
  }

  select(family: ThemeFamilyId, mode: ThemeMode): void {
    this.family.set(family);
    this.mode.set(mode);
  }

  /** Flips between light and dark within the current family. */
  toggleTheme(): void {
    this.mode.set(this.resolvedTheme().dark ? 'light' : 'dark');
  }

  private getFamily(id: ThemeFamilyId): ThemeFamily {
    const family = this.families.find((candidate) => candidate.id === id);
    if (!family) {
      throw new Error(`Unknown theme family: ${id}`);
    }
    return family;
  }

  private readStoredSelection(): ThemeSelection {
    if (typeof localStorage === 'undefined') {
      return DEFAULT_SELECTION;
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (isThemeSelection(parsed)) {
          return parsed;
        }
      }
    } catch {
      // Corrupted or legacy storage value — fall through to the default.
    }
    return DEFAULT_SELECTION;
  }

  private storeSelection(selection: ThemeSelection): void {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(selection));
    }
  }

  private readSystemDark(): boolean {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
  }

  private watchSystemDark(): void {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const media = window.matchMedia('(prefers-color-scheme: dark)');
      media.addEventListener('change', (event) => {
        this.systemDark.set(event.matches);
      });
    }
  }

  private applyTheme(theme: ThemeVariant): void {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', theme.id);
    }
  }
}
