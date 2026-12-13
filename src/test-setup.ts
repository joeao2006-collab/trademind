/**
 * Test environment shims. jsdom does not implement a few browser APIs that
 * charting libraries rely on; provide minimal stand-ins.
 */

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver
}
