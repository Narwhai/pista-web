import { TestBed } from '@angular/core/testing';

import { ThemeService } from './theme';

function stubSystemDark(matches: boolean): {
  emitChange: (next: boolean) => void;
} {
  let listener: ((event: { matches: boolean }) => void) | null = null;
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches,
    media: query,
    addEventListener: vi.fn((_event: string, cb: (event: { matches: boolean }) => void) => {
      listener = cb;
    }),
    removeEventListener: vi.fn(),
  }));
  return {
    emitChange: (next: boolean) => {
      listener?.({ matches: next });
    },
  };
}

describe('ThemeService', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  function createService(): ThemeService {
    // Allows creating a fresh service several times within one test.
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    return TestBed.inject(ThemeService);
  }

  it('defaults to flexoki light when nothing is stored', () => {
    const service = createService();
    expect(service.family()).toBe('flexoki');
    expect(service.mode()).toBe('light');
    expect(service.resolvedTheme().id).toBe('flexoki-light');
    expect(service.isDark()).toBe(false);
  });

  it('falls back to the default for legacy or corrupted storage values', () => {
    localStorage.setItem('app-theme', '"dark"');
    expect(createService().resolvedTheme().id).toBe('flexoki-light');

    localStorage.setItem('app-theme', '{not json');
    expect(createService().resolvedTheme().id).toBe('flexoki-light');

    localStorage.setItem('app-theme', '{"family":"nope","mode":"dark"}');
    expect(createService().resolvedTheme().id).toBe('flexoki-light');
  });

  it('restores a stored selection', () => {
    localStorage.setItem('app-theme', '{"family":"catppuccin","mode":"dark"}');
    const service = createService();
    expect(service.family()).toBe('catppuccin');
    expect(service.resolvedTheme().id).toBe('catppuccin-mocha');
  });

  it('resolves explicit light and dark modes within a family', () => {
    const service = createService();
    service.select('solarized', 'dark');
    expect(service.resolvedTheme().id).toBe('solarized-dark');
    service.select('solarized', 'light');
    expect(service.resolvedTheme().id).toBe('solarized-light');
  });

  it('applies the resolved theme to the document and persists the selection', () => {
    const service = createService();
    service.select('catppuccin', 'light');
    TestBed.tick();

    expect(document.documentElement.getAttribute('data-theme')).toBe('catppuccin-latte');
    expect(JSON.parse(localStorage.getItem('app-theme') ?? '')).toEqual({
      family: 'catppuccin',
      mode: 'light',
    });
  });

  it('toggles between light and dark within the current family', () => {
    const service = createService();
    service.select('solarized', 'light');

    service.toggleTheme();
    expect(service.family()).toBe('solarized');
    expect(service.resolvedTheme().id).toBe('solarized-dark');

    service.toggleTheme();
    expect(service.resolvedTheme().id).toBe('solarized-light');
  });

  it('resolves auto mode from the system color scheme', () => {
    stubSystemDark(true);
    const service = createService();
    service.select('catppuccin', 'auto');
    expect(service.resolvedTheme().id).toBe('catppuccin-mocha');
  });

  it('follows system color scheme changes while in auto mode', () => {
    const system = stubSystemDark(false);
    const service = createService();
    service.select('flexoki', 'auto');
    expect(service.resolvedTheme().id).toBe('flexoki-light');

    system.emitChange(true);
    expect(service.resolvedTheme().id).toBe('flexoki-dark');

    system.emitChange(false);
    expect(service.resolvedTheme().id).toBe('flexoki-light');
  });

  it('ignores the system color scheme for explicit modes', () => {
    stubSystemDark(true);
    const service = createService();
    service.select('flexoki', 'light');
    expect(service.resolvedTheme().id).toBe('flexoki-light');
  });
});
