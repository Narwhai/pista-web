import { Injectable, effect, signal } from '@angular/core';

/**
 * User-level shape/texture preferences applied on top of the active theme.
 * These map to the DaisyUI theme variables, so they work for every theme,
 * including runtime-registered ones.
 */
export interface AppearancePrefs {
  /** Corner radius in rem, applied to selector/field/box radii. */
  radius: number;
  /** Component border width in px. */
  border: number;
  /** Tactile shadows (DaisyUI --depth plus the custom sunken styles). */
  depth: boolean;
  /** Texture noise on DaisyUI components. */
  noise: boolean;
}

const STORAGE_KEY = 'app-appearance';

/** Matches the values baked into the theme blocks in styles.css. */
const INITIAL_PREFS: AppearancePrefs = {
  radius: 0,
  border: 1.5,
  depth: true,
  noise: true,
};

function isAppearancePrefs(value: unknown): value is AppearancePrefs {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate['radius'] === 'number' &&
    typeof candidate['border'] === 'number' &&
    typeof candidate['depth'] === 'boolean' &&
    typeof candidate['noise'] === 'boolean'
  );
}

@Injectable({
  providedIn: 'root',
})
export class AppearanceService {
  readonly prefs = signal<AppearancePrefs>(this.readStoredPrefs());

  constructor() {
    effect(() => {
      const prefs = this.prefs();
      this.apply(prefs);
      this.store(prefs);
    });
  }

  setRadius(radius: number): void {
    this.prefs.update((prefs) => ({ ...prefs, radius }));
  }

  setBorder(border: number): void {
    this.prefs.update((prefs) => ({ ...prefs, border }));
  }

  setDepth(depth: boolean): void {
    this.prefs.update((prefs) => ({ ...prefs, depth }));
  }

  setNoise(noise: boolean): void {
    this.prefs.update((prefs) => ({ ...prefs, noise }));
  }

  reset(): void {
    this.prefs.set(INITIAL_PREFS);
  }

  private readStoredPrefs(): AppearancePrefs {
    if (typeof localStorage === 'undefined') {
      return INITIAL_PREFS;
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (isAppearancePrefs(parsed)) {
          return parsed;
        }
      }
    } catch {
      // Corrupted storage value — fall through to the initial prefs.
    }
    return INITIAL_PREFS;
  }

  private store(prefs: AppearancePrefs): void {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    }
  }

  private apply(prefs: AppearancePrefs): void {
    if (typeof document === 'undefined') {
      return;
    }
    const root = document.documentElement;
    root.style.setProperty('--radius-selector', `${prefs.radius}rem`);
    root.style.setProperty('--radius-field', `${prefs.radius}rem`);
    root.style.setProperty('--radius-box', `${prefs.radius}rem`);
    root.style.setProperty('--border', `${prefs.border}px`);
    root.style.setProperty('--depth', prefs.depth ? '1' : '0');
    root.style.setProperty('--noise', prefs.noise ? '1' : '0');
    // The custom sunken styles can't read --depth numerically, so they key
    // off this attribute instead.
    if (prefs.depth) {
      root.removeAttribute('data-depth');
    } else {
      root.setAttribute('data-depth', 'off');
    }
  }
}
