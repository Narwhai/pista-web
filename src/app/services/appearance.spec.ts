import { TestBed } from '@angular/core/testing';

import { AppearanceService } from './appearance';

const APPLIED_PROPERTIES = [
  '--radius-selector',
  '--radius-field',
  '--radius-box',
  '--border',
  '--depth',
  '--noise',
];

describe('AppearanceService', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-depth');
    for (const property of APPLIED_PROPERTIES) {
      document.documentElement.style.removeProperty(property);
    }
  });

  function createService(): AppearanceService {
    // Allows creating a fresh service several times within one test.
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    return TestBed.inject(AppearanceService);
  }

  it('applies the initial prefs to the document root', () => {
    createService();
    TestBed.tick();

    const style = document.documentElement.style;
    expect(style.getPropertyValue('--radius-selector')).toBe('0rem');
    expect(style.getPropertyValue('--radius-field')).toBe('0rem');
    expect(style.getPropertyValue('--radius-box')).toBe('0rem');
    expect(style.getPropertyValue('--border')).toBe('1.5px');
    expect(style.getPropertyValue('--depth')).toBe('1');
    expect(style.getPropertyValue('--noise')).toBe('1');
    expect(document.documentElement.hasAttribute('data-depth')).toBe(false);
  });

  it('applies and persists preference updates', () => {
    const service = createService();
    service.setRadius(0.5);
    service.setBorder(2.5);
    TestBed.tick();

    const style = document.documentElement.style;
    expect(style.getPropertyValue('--radius-field')).toBe('0.5rem');
    expect(style.getPropertyValue('--radius-box')).toBe('0.5rem');
    expect(style.getPropertyValue('--border')).toBe('2.5px');

    expect(JSON.parse(localStorage.getItem('app-appearance') ?? '')).toEqual({
      radius: 0.5,
      border: 2.5,
      depth: true,
      noise: true,
    });
  });

  it('toggles the data-depth attribute for the custom sunken styles', () => {
    const service = createService();
    service.setDepth(false);
    TestBed.tick();
    expect(document.documentElement.getAttribute('data-depth')).toBe('off');
    expect(document.documentElement.style.getPropertyValue('--depth')).toBe('0');

    service.setDepth(true);
    TestBed.tick();
    expect(document.documentElement.hasAttribute('data-depth')).toBe(false);
    expect(document.documentElement.style.getPropertyValue('--depth')).toBe('1');
  });

  it('restores stored prefs on creation', () => {
    localStorage.setItem(
      'app-appearance',
      '{"radius":0.375,"border":2,"depth":false,"noise":false}',
    );
    const service = createService();
    TestBed.tick();

    expect(service.prefs()).toEqual({ radius: 0.375, border: 2, depth: false, noise: false });
    expect(document.documentElement.style.getPropertyValue('--radius-field')).toBe('0.375rem');
    expect(document.documentElement.getAttribute('data-depth')).toBe('off');
  });

  it('falls back to the initial prefs for corrupted or incomplete storage', () => {
    localStorage.setItem('app-appearance', '{not json');
    expect(createService().prefs()).toEqual({ radius: 0, border: 1.5, depth: true, noise: true });

    localStorage.setItem('app-appearance', '{"radius":"wide","border":2}');
    expect(createService().prefs()).toEqual({ radius: 0, border: 1.5, depth: true, noise: true });
  });

  it('resets to the initial prefs', () => {
    const service = createService();
    service.setRadius(0.75);
    service.setNoise(false);
    service.reset();
    TestBed.tick();

    expect(service.prefs()).toEqual({ radius: 0, border: 1.5, depth: true, noise: true });
    expect(document.documentElement.style.getPropertyValue('--radius-field')).toBe('0rem');
    expect(document.documentElement.style.getPropertyValue('--noise')).toBe('1');
  });
});
