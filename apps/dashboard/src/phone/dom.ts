// Tiny helpers for building the phone screen.

// Small helper to make an element with text. Uses textContent, never innerHTML,
// so a habit name can never be treated as code.
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  Object.assign(node, props)
  for (const child of children) node.append(child)
  return node
}

export function button(label: string, onClick: () => void, title = label): HTMLButtonElement {
  const b = el('button', { type: 'button', title }, label)
  b.setAttribute('aria-label', title)
  b.addEventListener('click', onClick)
  return b
}

