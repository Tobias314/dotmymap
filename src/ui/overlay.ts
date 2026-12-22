import { h } from './dom';

/**
 * Shows a full-screen layer that the Android back button closes.
 * `build` receives a `close` function; the promise resolves with its argument,
 * or with null if the layer was dismissed.
 */
export function openOverlay<T>(build: (el: HTMLElement, close: (result: T | null) => void) => (() => void) | void): Promise<T | null> {
  return new Promise((resolve) => {
    const el = h('div', { className: 'overlay' });
    let result: T | null = null;
    history.pushState({ overlay: true }, '');
    const onPop = () => {
      window.removeEventListener('popstate', onPop);
      cleanup?.();
      el.remove();
      resolve(result);
    };
    window.addEventListener('popstate', onPop);
    document.body.append(el);
    const cleanup = build(el, (value) => {
      result = value;
      history.back();
    });
  });
}
