import { TestBed } from '@angular/core/testing';

import { BreakpointService, COARSE_POINTER_MEDIA_QUERY, MOBILE_MEDIA_QUERY } from './breakpoint';

type MediaChangeListener = (event: { matches: boolean }) => void;

/**
 * Stubs window.matchMedia (missing in jsdom) with per-query match state and
 * change listeners, mirroring the pattern used in theme.spec.ts.
 */
function stubMatchMedia(initialMatches: Record<string, boolean>): {
  setMatches: (query: string, matches: boolean) => void;
} {
  const listeners = new Map<string, Set<MediaChangeListener>>();

  window.matchMedia = vi.fn().mockImplementation((query: string) => {
    const addListener = (cb: MediaChangeListener) => {
      const queryListeners = listeners.get(query) ?? new Set<MediaChangeListener>();
      queryListeners.add(cb);
      listeners.set(query, queryListeners);
    };

    return {
      matches: initialMatches[query] ?? false,
      media: query,
      // CDK BreakpointObserver still uses the legacy MediaQueryList listener API.
      addListener: vi.fn(addListener),
      removeListener: vi.fn(),
      addEventListener: vi.fn((_event: string, cb: MediaChangeListener) => addListener(cb)),
      removeEventListener: vi.fn(),
    };
  });

  return {
    setMatches: (query: string, matches: boolean) => {
      for (const listener of listeners.get(query) ?? []) {
        listener({ matches });
      }
    },
  };
}

describe('BreakpointService', () => {
  function createService(): BreakpointService {
    // Allows creating a fresh service several times within one test.
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    return TestBed.inject(BreakpointService);
  }

  it('reports not mobile and not coarse when no media query matches', () => {
    stubMatchMedia({});
    const service = createService();
    expect(service.isMobile()).toBe(false);
    expect(service.isCoarsePointer()).toBe(false);
  });

  it('reports mobile below the md breakpoint', () => {
    stubMatchMedia({ [MOBILE_MEDIA_QUERY]: true });
    expect(createService().isMobile()).toBe(true);
  });

  it('reports a coarse primary pointer', () => {
    stubMatchMedia({ [COARSE_POINTER_MEDIA_QUERY]: true });
    expect(createService().isCoarsePointer()).toBe(true);
  });

  it('follows viewport changes across the md breakpoint', async () => {
    const media = stubMatchMedia({ [MOBILE_MEDIA_QUERY]: false });
    const service = createService();
    expect(service.isMobile()).toBe(false);

    // CDK BreakpointObserver debounces change emissions with debounceTime(0),
    // so updates land on the next macrotask.
    const flushDebounce = () => new Promise((resolve) => setTimeout(resolve, 10));

    media.setMatches(MOBILE_MEDIA_QUERY, true);
    await flushDebounce();
    expect(service.isMobile()).toBe(true);

    media.setMatches(MOBILE_MEDIA_QUERY, false);
    await flushDebounce();
    expect(service.isMobile()).toBe(false);
  });
});
