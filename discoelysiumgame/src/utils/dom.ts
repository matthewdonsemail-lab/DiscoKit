// DOM lookups for elements the page always has. They throw at once, naming the
// element, instead of failing later on a null.
export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
}

export function query<T extends Element = HTMLElement>(selector: string, root: ParentNode = document): T {
  const el = root.querySelector<T & Element>(selector);
  if (!el) throw new Error(`Missing element ${selector}`);
  return el;
}

// Add a <style> element with this CSS to the end of <head>.
export function addStyle(css: string): HTMLStyleElement {
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);
  return style;
}
