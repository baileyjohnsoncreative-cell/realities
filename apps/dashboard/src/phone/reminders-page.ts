// Reminders page on the phone: plan the week once, then tick things off here or on the glasses.

import {
  type ReminderData,
  DAY_FULL,
  DAY_NAMES,
  MAX_REMINDERS,
  MAX_TEXT,
  addReminder,
  clearDone,
  editReminder,
  isLate,
  isPlanningDay,
  removeReminder,
  setPlanningDay,
  toggleReminder,
  weekOrder,
  weekday,
} from '../reminders.ts'
import type { Store } from '../store.ts'
import { button, el } from './dom.ts'

// A day picker: "Any day", Monday ... Sunday.
function dayPicker(value: number | null, order: number[] = weekOrder(0)): HTMLSelectElement {
  const select = el('select', {})
  select.append(el('option', { value: '' }, 'Any day'))
  for (const i of order) select.append(el('option', { value: String(i) }, DAY_FULL[i]))
  select.value = value === null ? '' : String(value)
  return select
}

const readDay = (select: HTMLSelectElement) => (select.value === '' ? null : Number(select.value))

export function remindersPage(store: Store<ReminderData>): HTMLElement[] {
  const data = store.get()
  const today = weekday()

  const plan = el(
    'section',
    {},
    el('h2', {}, isPlanningDay(data, today) ? "It's planning day: what's on this week?" : 'Add a reminder'),
  )
  const text = el('input', { type: 'text', placeholder: 'e.g. Send invoices', maxLength: MAX_TEXT, className: 'grow' })
  const order = weekOrder(data.planningDay)
  const day = dayPicker(today, order)
  const add = () => {
    store.update((d) => addReminder(d, text.value, readDay(day)))
    text.value = ''
  }
  text.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') add()
  })
  const addRow = el('div', { className: 'row' }, text, day, button('Add', add))
  if (data.items.length >= MAX_REMINDERS) addRow.hidden = true
  plan.append(addRow)

  // This week's list, grouped by day in calendar order.
  const start = DAY_FULL[data.planningDay]
  const week = el('section', {}, el('h2', {}, `This week (from ${start} ${data.weekOf.slice(5).replace('-', '/')})`))
  const groups: (number | null)[] = [...order, null]
  for (const g of groups) {
    const items = data.items.filter((r) => r.day === g)
    if (!items.length) continue
    week.append(el('div', { className: 'label' }, g === null ? 'Any day' : g === today ? `${DAY_FULL[g]} (today)` : DAY_FULL[g]))
    for (const r of items) {
      const box = el('input', { type: 'checkbox', checked: r.done })
      box.addEventListener('change', () => store.update((d) => toggleReminder(d, r.id)))
      const name = el('input', { type: 'text', value: r.text, maxLength: MAX_TEXT, className: 'grow' })
      const move = dayPicker(r.day, order)
      const save = () => store.update((d) => editReminder(d, r.id, name.value, readDay(move)))
      name.addEventListener('change', save)
      move.addEventListener('change', save)
      const row = el('div', { className: 'row' }, box, name, move, button('✕', () => store.update((d) => removeReminder(d, r.id)), `Remove ${r.text}`))
      if (isLate(r, today, data.planningDay)) row.title = r.carried ? 'Carried over from last week' : 'Late'
      week.append(row)
    }
  }
  if (!data.items.length) week.append(el('p', { className: 'hint' }, 'Nothing planned yet.'))
  if (data.items.some((r) => r.done)) week.append(el('div', { className: 'row' }, button('Clear finished', () => store.update(clearDone))))

  const planningDay = dayPicker(data.planningDay)
  planningDay.querySelector('option[value=""]')?.remove()
  planningDay.addEventListener('change', () => store.update((d) => setPlanningDay(d, Number(planningDay.value), new Date())))
  const settings = el(
    'section',
    {},
    el('label', { className: 'row' }, el('span', { className: 'grow' }, 'Planning day'), planningDay),
    el(
      'p',
      { className: 'hint' },
      `Your week starts on ${DAY_NAMES[data.planningDay]}, and that day the glasses remind you to plan it. ` +
        'Each new week, finished reminders are cleared and unfinished ones carry over as "late".',
    ),
  )

  return [plan, week, settings]
}
