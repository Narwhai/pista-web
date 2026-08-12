/**
 * Global test setup for the unit-test builder (registered in angular.json).
 *
 * jsdom does not implement ResizeObserver; components that observe element
 * sizes (e.g. the tracklist) need a no-op stand-in so specs can render them.
 */
class ResizeObserverStub implements ResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = ResizeObserverStub;
}
