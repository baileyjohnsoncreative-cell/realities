// Weekly reminders logic: no glasses code here, so it can be tested on a computer.
//
// How it works:
//   - Your week starts on your "planning day" (Sunday to start). That day you add
//     the week's reminders on your phone. Each one is for a day or "any day".
//   - The glasses show what's due: late ones and today's first, then the rest.
//   - When a new week starts, finished reminders are cleared and unfinished ones
//     carry over, marked so you can see they're from last week.

export interface Reminder {
  id: string
  text: string
  day: number | null // 0 = Monday ... 6 = Sunday, null = any day this week
  done: boolean
  carried: boolean // came over from last week unfinished
}

export interface ReminderData {
  version: 1
  weekOf: string // the first day (planning day) of the week these are for, like "2026-12-20"
  planningDay: number // 0 = Monday ... 6 = Sunday
  items: Reminder[]
}

export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const DAY_FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
export const MAX_REMINDERS = 40
export const MAX_TEXT = 50

function key(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${m}-${d}`
}

// Monday = 0 ... Sunday = 6 (JavaScript counts from Sunday, so we shift it).
export function weekday(date: Date = new Date()): number {
  return (date.getDay() + 6) % 7
}

// How far into the week a day is: 0 = the planning day, 6 = the day before the next one.
export function position(day: number, planningDay: number): number {
  return (day - planningDay + 7) % 7
}

// The date your current week started (the most recent planning day, maybe today).
export function weekStart(date: Date, planningDay: number): string {
  const back = position(weekday(date), planningDay)
  return key(new Date(date.getFullYear(), date.getMonth(), date.getDate() - back))
}

// The days of the week in your order, starting with your planning day.
export function weekOrder(planningDay: number): number[] {
  return [0, 1, 2, 3, 4, 5, 6].map((i) => (planningDay + i) % 7)
}

export function defaultReminders(now: Date = new Date()): ReminderData {
  return { version: 1, weekOf: weekStart(now, 6), planningDay: 6, items: [] }
}

// Call this whenever the app opens or the day changes. On a new week it clears
// finished reminders and carries the rest over.
export function rollWeek(data: ReminderData, now: Date = new Date()): ReminderData {
  const week = weekStart(now, data.planningDay)
  if (week <= data.weekOf) return data // same week (or the clock went backwards)
  const items = data.items.filter((r) => !r.done).map((r) => ({ ...r, carried: true }))
  return { ...data, weekOf: week, items }
}

// Late = it was for a day earlier this week, or it's carried over from last week.
export function isLate(r: Reminder, today: number, planningDay: number): boolean {
  return !r.done && (r.carried || (r.day !== null && position(r.day, planningDay) < position(today, planningDay)))
}

// The order shown on the glasses: late and today first, then later days,
// then "any day", then finished ones at the bottom.
export function sortedForGlasses(data: ReminderData, today: number): Reminder[] {
  const order = (r: Reminder) => (r.day === null ? 7 : position(r.day, data.planningDay))
  const rank = (r: Reminder) => {
    if (r.done) return 4
    if (isLate(r, today, data.planningDay) || r.day === today) return 0
    if (r.day !== null) return 1
    return 2
  }
  return data.items
    .map((r, i) => ({ r, i }))
    .sort((a, b) => rank(a.r) - rank(b.r) || order(a.r) - order(b.r) || a.i - b.i)
    .map(({ r }) => r)
}

export function dueToday(data: ReminderData, today: number): number {
  return data.items.filter((r) => !r.done && (r.day === today || isLate(r, today, data.planningDay))).length
}

export function reminderRow(r: Reminder, today: number, planningDay: number): string {
  const mark = r.done ? '●' : '○'
  const when = r.day === null ? '' : r.day === today ? 'today' : DAY_NAMES[r.day]
  const tag = isLate(r, today, planningDay) ? 'late' : when
  return `${mark} ${r.text}${tag ? '  ' + tag : ''}`.slice(0, 64)
}

export function isPlanningDay(data: ReminderData, today: number): boolean {
  return today === data.planningDay
}

// ---- Editing (from the phone) ----

function cleanText(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT)
}

function validDay(day: number | null): number | null {
  return day !== null && Number.isInteger(day) && day >= 0 && day <= 6 ? day : null
}

export function addReminder(data: ReminderData, text: string, day: number | null): ReminderData {
  const clean = cleanText(text)
  if (!clean || data.items.length >= MAX_REMINDERS) return data
  const id = `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  return { ...data, items: [...data.items, { id, text: clean, day: validDay(day), done: false, carried: false }] }
}

export function toggleReminder(data: ReminderData, id: string): ReminderData {
  return { ...data, items: data.items.map((r) => (r.id === id ? { ...r, done: !r.done } : r)) }
}

export function editReminder(data: ReminderData, id: string, text: string, day: number | null): ReminderData {
  const clean = cleanText(text)
  if (!clean) return data
  // Giving it a new day means it's planned again, so it's no longer "late from last week".
  return {
    ...data,
    items: data.items.map((r) => (r.id === id ? { ...r, text: clean, day: validDay(day), carried: false } : r)),
  }
}

export function removeReminder(data: ReminderData, id: string): ReminderData {
  return { ...data, items: data.items.filter((r) => r.id !== id) }
}

export function clearDone(data: ReminderData): ReminderData {
  return { ...data, items: data.items.filter((r) => !r.done) }
}

// Changing the planning day moves where this week starts, without clearing anything.
export function setPlanningDay(data: ReminderData, day: number, now: Date = new Date()): ReminderData {
  return validDay(day) === null ? data : { ...data, planningDay: day, weekOf: weekStart(now, day) }
}

// ---- Saving ----

export function parseReminders(text: string | null | undefined, now: Date = new Date()): ReminderData {
  const fallback = defaultReminders(now)
  if (!text) return fallback
  try {
    const raw = JSON.parse(text)
    if (!raw || !Array.isArray(raw.items)) return fallback
    const items: Reminder[] = raw.items
      .filter((r: any) => r && typeof r.id === 'string' && typeof r.text === 'string')
      .map((r: any) => ({
        id: r.id,
        text: cleanText(r.text),
        day: validDay(typeof r.day === 'number' ? r.day : null),
        done: r.done === true,
        carried: r.carried === true,
      }))
      .filter((r: Reminder) => r.text)
      .slice(0, MAX_REMINDERS)
    const weekOf = typeof raw.weekOf === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.weekOf) ? raw.weekOf : fallback.weekOf
    const planningDay = validDay(raw.planningDay) ?? fallback.planningDay
    return rollWeek({ version: 1, weekOf, planningDay, items }, now)
  } catch {
    return fallback
  }
}

export function serializeReminders(data: ReminderData): string {
  return JSON.stringify(data)
}
