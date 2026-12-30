// jsdom has no ResizeObserver. This one reports each image once when it's observed, like a
// browser does, and `resizeAll()` reports them again, as if the window had been resized. jsdom has
// no layout either, so the size reported is the image's `width` and `height` (which tests mock).
const observers = new Set<FakeResizeObserver>();

class FakeResizeObserver {
  private targets = new Set<Element>();
  constructor(private callback: ResizeObserverCallback) {}
  observe(target: Element) {
    this.targets.add(target);
    observers.add(this);
    this.report();
  }
  unobserve(target: Element) {
    this.targets.delete(target);
  }
  disconnect() {
    this.targets.clear();
    observers.delete(this);
  }
  report() {
    const entries = [...this.targets].map((target) => {
      const { width, height } = target as HTMLImageElement;
      return { target, contentRect: { width, height } } as ResizeObserverEntry;
    });
    if (entries.length) this.callback(entries, this as unknown as ResizeObserver);
  }
}

globalThis.ResizeObserver = FakeResizeObserver as unknown as typeof ResizeObserver;

export const resizeAll = () => observers.forEach((o) => o.report());
