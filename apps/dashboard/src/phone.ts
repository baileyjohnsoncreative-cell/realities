// The phone screen (inside the Even app). Use it to see your stats and to
// edit your habit stack. Everything here is also saved for the glasses.

import {
  type HabitData,
  MAX_HABITS,
  MAX_NAME,
  addHabit,
  addWater,
  bestStreak,
  currentStreak,
  getDay,
  isComplete,
  level,
  moveHabit,
  removeHabit,
  renameHabit,
  setWaterGoal,
  toggleHabit,
  totalPoints,
  POINTS,
} from './habits.ts'
import type { HabitStore } from './store.ts'

// Small helper to make an element with text. Uses textContent, never innerHTML,
// so a habit name can never be treated as code.
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  Object.assign(node, props)
  for (const child of children) node.append(child)
  return node
}

function button(label: string, onClick: () => void, title = label): HTMLButtonElement {
  const b = el('button', { type: 'button', title }, label)
  b.setAttribute('aria-label', title)
  b.addEventListener('click', onClick)
  return b
}

export function startPhone(root: HTMLElement, store: HabitStore): void {
  const render = (data: HabitData) => {
    const today = store.today()
    const day = getDay(data, today)
    const points = totalPoints(data)
    const toNext = POINTS.perLevel - (points % POINTS.perLevel)

    // --- Stats ---
    const stats = el(
      'section',
      { className: 'stats' },
      stat('Streak', days(currentStreak(data, today))),
      stat('Best', days(bestStreak(data))),
      stat('Points', `★ ${points}`),
      stat('Level', `${level(points)}`, `${toNext} pts to next`),
    )

    // --- Today ---
    const water = el(
      'div',
      { className: 'row' },
      el('span', { className: 'grow' }, `Water ${day.water} / ${data.waterGoal}`),
      button('−', () => store.update((d, t) => addWater(d, t, -1)), 'One less glass'),
      button('+', () => store.update((d, t) => addWater(d, t, 1)), 'One more glass'),
    )
    const checks = data.habits.map((h) => {
      const box = el('input', { type: 'checkbox', checked: day.done.includes(h.id) })
      box.addEventListener('change', () => store.update((d, t) => toggleHabit(d, t, h.id)))
      return el('label', { className: 'row' }, box, el('span', { className: 'grow' }, h.name))
    })
    const todayBox = el(
      'section',
      {},
      el('h2', {}, isComplete(data, day) ? 'Today: stack complete! 🎉' : 'Today'),
      water,
      ...checks,
    )

    // --- Edit the stack ---
    const editRows = data.habits.map((h, i) => {
      const name = el('input', { type: 'text', value: h.name, maxLength: MAX_NAME, className: 'grow' })
      name.addEventListener('change', () => store.update((d) => renameHabit(d, h.id, name.value)))
      const up = button('↑', () => store.update((d) => moveHabit(d, h.id, -1)), 'Move up')
      const down = button('↓', () => store.update((d) => moveHabit(d, h.id, 1)), 'Move down')
      up.disabled = i === 0
      down.disabled = i === data.habits.length - 1
      return el(
        'div',
        { className: 'row' },
        name,
        up,
        down,
        button('✕', () => store.update((d) => removeHabit(d, h.id)), `Remove ${h.name}`),
      )
    })
    const newName = el('input', { type: 'text', placeholder: 'New habit', maxLength: MAX_NAME, className: 'grow' })
    const add = () => {
      store.update((d) => addHabit(d, newName.value))
      newName.value = ''
    }
    newName.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') add()
    })
    const addRow = el('div', { className: 'row' }, newName, button('Add', add))
    if (data.habits.length >= MAX_HABITS) addRow.hidden = true

    const goal = el('input', { type: 'number', min: '1', max: '20', value: String(data.waterGoal), className: 'small' })
    goal.addEventListener('change', () => store.update((d) => setWaterGoal(d, Number(goal.value))))

    const editBox = el(
      'section',
      {},
      el('h2', {}, 'Your habit stack'),
      el('p', { className: 'hint' }, 'In the order you do them. Water is always first on the glasses.'),
      ...editRows,
      addRow,
      el('label', { className: 'row' }, el('span', { className: 'grow' }, 'Water goal (glasses a day)'), goal),
    )

    root.replaceChildren(el('h1', {}, 'Habits'), stats, todayBox, editBox)
  }

  render(store.get())
  store.onChange(render)
}

function days(n: number): string {
  return n === 1 ? '1 day' : `${n} days`
}

function stat(label: string, value: string, note = ''): HTMLElement {
  return el(
    'div',
    { className: 'stat' },
    el('div', { className: 'label' }, label),
    el('div', { className: 'value' }, value),
    el('div', { className: 'label' }, note),
  )
}
