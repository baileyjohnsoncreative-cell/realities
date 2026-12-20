// Teleprompter page on the phone: add, edit and delete scripts, set your
// speaking speed, and send a script to the glasses.
//
// For now you paste scripts in here. Loading them from a Google Drive folder by
// voice comes later (it needs the small server from a later step).

import {
  type ScriptData,
  MAX_SCRIPTS,
  MAX_SCRIPT_CHARS,
  MAX_TITLE,
  addScript,
  readingTime,
  removeScript,
  setWpm,
  updateScript,
  wordCount,
} from '../prompter.ts'
import type { Store } from '../store.ts'
import { button, el } from './dom.ts'

export interface ScriptsPageActions {
  showOnGlasses(scriptId: string): void
}

// Which script is open in the editor ('' = none, 'new' = a new one). Kept outside
// the page so a redraw doesn't close the editor.
let editing = ''

export function scriptsPage(store: Store<ScriptData>, actions: ScriptsPageActions, redraw: () => void): HTMLElement[] {
  const data = store.get()

  const list = data.scripts.map((s) =>
    el(
      'div',
      { className: 'row' },
      el(
        'span',
        { className: 'grow' },
        s.title,
        el('div', { className: 'label' }, `${wordCount(s.text)} words · ${readingTime(s.text, data.wpm)}`),
      ),
      button('Play', () => actions.showOnGlasses(s.id), `Show ${s.title} on the glasses`),
      button('Edit', () => {
        editing = s.id
        redraw()
      }),
    ),
  )

  const addButton = button('+ New script', () => {
    editing = 'new'
    redraw()
  })
  addButton.hidden = data.scripts.length >= MAX_SCRIPTS

  const speed = el('input', { type: 'number', min: '60', max: '250', step: '10', value: String(data.wpm), className: 'small' })
  speed.addEventListener('change', () => store.update((d) => setWpm(d, Number(speed.value))))

  const scriptsBox = el(
    'section',
    {},
    el('h2', {}, 'Your scripts'),
    el('p', { className: 'hint' }, 'Tap Play, then start talking. The words move while you talk and wait when you stop.'),
    ...(list.length ? list : [el('p', { className: 'hint' }, 'No scripts yet.')]),
    el('div', { className: 'row' }, addButton),
    el(
      'label',
      { className: 'row' },
      el('span', { className: 'grow' }, 'Speaking speed (words a minute)'),
      speed,
    ),
  )

  return editing ? [editor(store, redraw), scriptsBox] : [scriptsBox]
}

function editor(store: Store<ScriptData>, redraw: () => void): HTMLElement {
  const existing = store.get().scripts.find((s) => s.id === editing)
  const title = el('input', { type: 'text', placeholder: 'Title', maxLength: MAX_TITLE, value: existing?.title ?? '' })
  const text = el('textarea', { placeholder: 'Paste your script here', maxLength: MAX_SCRIPT_CHARS, value: existing?.text ?? '' })
  const close = () => {
    editing = ''
    redraw()
  }
  const save = () => {
    if (!text.value.trim()) return
    if (existing) store.update((d) => updateScript(d, existing.id, title.value, text.value))
    else store.update((d) => addScript(d, title.value, text.value))
    close()
  }
  const buttons = el('div', { className: 'row' }, el('span', { className: 'grow' }), button('Cancel', close), button('Save', save))
  if (existing) {
    buttons.prepend(
      button('Delete', () => {
        store.update((d) => removeScript(d, existing.id))
        close()
      }),
    )
  }
  return el('section', { className: 'editor' }, el('h2', {}, existing ? 'Edit script' : 'New script'), title, text, buttons)
}
