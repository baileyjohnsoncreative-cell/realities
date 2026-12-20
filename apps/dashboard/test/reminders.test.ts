// Checks the weekly reminders rules on a computer. Run with: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getTextWidth } from '@evenrealities/pretext'
import {
  addReminder,
  clearDone,
  defaultReminders,
  dueToday,
  editReminder,
  isLate,
  setPlanningDay,
  weekOrder,
  weekStart,
  parseReminders,
  reminderRow,
  rollWeek,
  serializeReminders,
  sortedForGlasses,
  toggleReminder,
  weekday,
} from '../src/reminders.ts'

const WED = new Date(2026, 11, 16) // Wednesday 16 Dec 2026
const NEXT_SUN = new Date(2026, 11, 20) // a new week starts on the planning day (Sunday)
const SAT = new Date(2026, 11, 19)

test('weeks start on the planning day', () => {
  assert.equal(weekday(WED), 2)
  assert.equal(weekday(NEXT_SUN), 6)
  assert.equal(weekStart(WED, 6), '2026-12-13')
  assert.equal(weekStart(SAT, 6), '2026-12-13')
  assert.equal(weekStart(NEXT_SUN, 6), '2026-12-20') // planning day is day one of the new week
  assert.equal(weekStart(new Date(2027, 0, 1), 0), '2026-12-28') // Monday start, across a new year
  assert.deepEqual(weekOrder(6), [6, 0, 1, 2, 3, 4, 5])
  // Moving the planning day moves this week's start but keeps the reminders.
  const moved = setPlanningDay(addReminder(defaultReminders(WED), 'x', 2), 0, WED)
  assert.equal(moved.weekOf, '2026-12-14')
  assert.equal(moved.items.length, 1)
})

function sample() {
  let d = defaultReminders(WED)
  d = addReminder(d, 'Book venue', 0) // Monday: late by Wednesday
  d = addReminder(d, 'Send invoices', 2) // today
  d = addReminder(d, 'Call the printer', 3) // Thursday
  d = addReminder(d, 'Plan posts', null) // any day
  return d
}

test('glasses order: late and today first, then later days, any day, finished', () => {
  let d = sample()
  const plan = d.items.find((r) => r.text === 'Plan posts')!
  d = toggleReminder(d, d.items.find((r) => r.text === 'Call the printer')!.id)
  const order = sortedForGlasses(d, 2).map((r) => r.text)
  assert.deepEqual(order, ['Book venue', 'Send invoices', 'Plan posts', 'Call the printer'])
  assert.equal(dueToday(d, 2), 2)
  assert.equal(reminderRow(d.items[0], 2, 6), '○ Book venue  late')
  assert.equal(reminderRow(d.items[1], 2, 6), '○ Send invoices  today')
  assert.equal(reminderRow(plan, 2, 6), '○ Plan posts')
  // A Saturday reminder isn't late on Wednesday: Saturday comes later in a Sunday-start week.
  assert.equal(isLate({ ...plan, day: 5 }, 2, 6), false)
})

test('a new week clears finished ones and carries the rest over as late', () => {
  let d = sample()
  d = toggleReminder(d, d.items[1].id) // invoices done
  assert.equal(rollWeek(d, SAT), d) // Saturday is still the same week
  const next = rollWeek(d, NEXT_SUN)
  assert.equal(next.weekOf, '2026-12-20')
  assert.deepEqual(next.items.map((r) => r.text), ['Book venue', 'Call the printer', 'Plan posts'])
  assert.ok(next.items.every((r) => r.carried && isLate(r, 6, 6)))
  assert.equal(rollWeek(next, NEXT_SUN), next) // same week: nothing changes
  // Re-planning a carried one for a day this week makes it normal again.
  const replanned = editReminder(next, next.items[0].id, 'Book venue', 4)
  assert.equal(isLate(replanned.items[0], 6, 6), false)
})

test('editing, clearing and saving', () => {
  let d = sample()
  assert.equal(addReminder(d, '   ', 1).items.length, 4)
  assert.equal(addReminder(d, 'Bad day', 9).items.at(-1)!.day, null)
  d = toggleReminder(d, d.items[0].id)
  assert.equal(clearDone(d).items.length, 3)
  assert.deepEqual(parseReminders(serializeReminders(d), WED), d)
  // Loading last week's save on a new week rolls it over.
  assert.equal(parseReminders(serializeReminders(d), NEXT_SUN).weekOf, '2026-12-20')
  assert.deepEqual(parseReminders('nope', WED), defaultReminders(WED))
})

test('long reminders still fit a glasses row', () => {
  const d = addReminder(defaultReminders(WED), 'W'.repeat(80), 2)
  assert.ok(reminderRow(d.items[0], 2, 6).length <= 64)
  assert.ok(getTextWidth('Tap: done  Tap+hold: tabs') <= 566)
  assert.ok(getTextWidth('Wednesday: plan your week on your phone') <= 566)
})

test('wide rows are shortened to one glasses line', async () => {
  const { fitRow } = await import('../src/view.ts')
  const row = fitRow('○ ' + 'W'.repeat(50) + '  today')
  assert.ok(row.endsWith('...'))
  assert.ok(getTextWidth(row) <= 566)
})
