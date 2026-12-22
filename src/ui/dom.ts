type Child = Node | string | null | undefined | false;

/** Creates an element. Strings become text nodes, so user input is never parsed as HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<Omit<HTMLElementTagNameMap[K], 'style'>> & { ariaLabel?: string } = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children.filter((c): c is Node | string => !!c || c === ''));
  return el;
}

export function button(label: string, onclick: () => void, className = ''): HTMLButtonElement {
  return h('button', { type: 'button', className, onclick }, label);
}

export function header(title: string, back: (() => void) | null, ...actions: HTMLElement[]): HTMLElement {
  return h(
    'header',
    {},
    back && h('button', { type: 'button', className: 'icon', ariaLabel: 'Back', onclick: back }, '←'),
    h('h1', {}, title),
    ...actions,
  );
}

let toastTimer = 0;

export function toast(message: string, action?: { label: string; run(): void }, ms = action ? 8000 : 4000): void {
  document.querySelector('.toast')?.remove();
  clearTimeout(toastTimer);
  const el = h('div', { className: 'toast', role: 'status' }, h('span', {}, message));
  if (action)
    el.append(
      button(action.label, () => {
        el.remove();
        action.run();
      }),
    );
  document.body.append(el);
  if (Number.isFinite(ms)) toastTimer = window.setTimeout(() => el.remove(), ms);
}

/** Resolves true on confirm. */
export function confirmDialog(title: string, text: string, confirmLabel: string, className = 'danger'): Promise<boolean> {
  return dialog(title, h('p', {}, text), confirmLabel, className);
}

/** Resolves to the trimmed text, or null if cancelled or empty. */
export async function promptDialog(title: string, value: string): Promise<string | null> {
  const input = h('input', { type: 'text', value, maxLength: 80, ariaLabel: title });
  const accepted = dialog(title, input, 'Save', 'primary');
  input.select();
  return ((await accepted) && input.value.trim()) || null;
}

function dialog(title: string, body: HTMLElement, label: string, className: string): Promise<boolean> {
  return new Promise((resolve) => {
    const el = h(
      'dialog',
      {},
      h(
        'form',
        { method: 'dialog' },
        h('h2', {}, title),
        body,
        h(
          'div',
          { className: 'row' },
          button('Cancel', () => el.close()),
          h('button', { type: 'submit', value: 'ok', className }, label),
        ),
      ),
    );
    el.addEventListener('close', () => {
      el.remove();
      resolve(el.returnValue === 'ok');
    });
    document.body.append(el);
    el.showModal();
  });
}

export function formatDistance(metres: number): string {
  if (metres < 10) return `${metres.toFixed(1)} m`;
  if (metres < 1000) return `${Math.round(metres)} m`;
  return `${(metres / 1000).toFixed(metres < 10000 ? 1 : 0)} km`;
}
