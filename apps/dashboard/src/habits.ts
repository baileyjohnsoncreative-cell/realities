// Habit tracker logic: no glasses code in here, just the rules.
// Keeping it separate means we can test it on a computer (see test/habits.test.ts).
//
// Words used below:
//   - "stack"    = your habits, in the order you like to do them (habit stacking).
//   - "complete" = every habit in the stack is done AND you hit your water goal.
//   - "streak"   = how many complete days in a row.

export interface Habit {
  id: string
  name: string
}

export interface DayLog {
  water: number // glasses drunk that day
  done: string[] // ids of habits ticked off that day
}

export interface HabitData {
  version: 1
  habits: Habit[]
  waterGoal: number
  days: Record<string, DayLog> // key is the date, like "2026-12-20"
}

// Starter habits Bailey picked. Water is always on the list separately. Change them on the phone screen.
export function defaultData(): HabitData {
  return {
    version: 1,
    habits: [
      { id: 'brain', name: 'Brain training' },
      { id: 'workout', name: 'Workout' },
      { id: 'neuro', name: 'Neuroscience course 30 min' },
    ],
    waterGoal: 8,
    days: {},
  }
}

// GUESS: points rules. Easy to change here.
export const POINTS = {
  perGlass: 5, // only counts up to the water goal
  perHabit: 10,
  completeBonus: 25,
  perLevel: 100,
}

export const MAX_HABITS = 18 // the glasses list holds 20 rows; water uses one
export const MAX_NAME = 40
const KEEP_DAYS = 400

// Today's date as "YYYY-MM-DD" in the phone's own time zone.
export function dayKey(date: Date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function previousDay(key: string): string {
  const [y, m, d] = key.split('-').map(Number)
  return dayKey(new Date(y, m - 1, d - 1))
}

export function getDay(data: HabitData, key: string): DayLog {
  return data.days[key] ?? { water: 0, done: [] }
}

function setDay(data: HabitData, key: string, day: DayLog): HabitData {
  return { ...data, days: { ...data.days, [key]: day } }
}

export function addWater(data: HabitData, key: string, amount = 1): HabitData {
  const day = getDay(data, key)
  return setDay(data, key, { ...day, water: Math.max(0, Math.min(99, day.water + amount)) })
}

export function toggleHabit(data: HabitData, key: string, habitId: string): HabitData {
  const day = getDay(data, key)
  const done = day.done.includes(habitId) ? day.done.filter((id) => id !== habitId) : [...day.done, habitId]
  return setDay(data, key, { ...day, done })
}

// Only habits still in the stack count, so deleting a habit doesn't break old days.
function doneCount(data: HabitData, day: DayLog): number {
  return data.habits.filter((h) => day.done.includes(h.id)).length
}

export function isComplete(data: HabitData, day: DayLog): boolean {
  return doneCount(data, day) === data.habits.length && day.water >= data.waterGoal
}

export function dayPoints(data: HabitData, day: DayLog): number {
  let pts = Math.min(day.water, data.waterGoal) * POINTS.perGlass + doneCount(data, day) * POINTS.perHabit
  if (isComplete(data, day)) pts += POINTS.completeBonus
  return pts
}

export function totalPoints(data: HabitData): number {
  return Object.values(data.days).reduce((sum, day) => sum + dayPoints(data, day), 0)
}

export function level(points: number): number {
  return Math.floor(points / POINTS.perLevel) + 1
}

// Complete days in a row. Today only adds to the streak once it's complete,
// and an unfinished today doesn't break yesterday's streak.
export function currentStreak(data: HabitData, today: string): number {
  let key = isComplete(data, getDay(data, today)) ? today : previousDay(today)
  let streak = 0
  while (data.days[key] && isComplete(data, data.days[key])) {
    streak += 1
    key = previousDay(key)
  }
  return streak
}

export function bestStreak(data: HabitData): number {
  const keys = Object.keys(data.days).sort()
  let best = 0
  let run = 0
  let prev = ''
  for (const key of keys) {
    if (!isComplete(data, data.days[key])) {
      run = 0
    } else {
      run = prev && previousDay(key) === prev && run > 0 ? run + 1 : 1
      best = Math.max(best, run)
    }
    prev = key
  }
  return best
}

// ---- Editing the stack (from the phone screen) ----

export function cleanName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME)
}

export function addHabit(data: HabitData, name: string): HabitData {
  const clean = cleanName(name)
  if (!clean || data.habits.length >= MAX_HABITS) return data
  const id = `h${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  return { ...data, habits: [...data.habits, { id, name: clean }] }
}

export function renameHabit(data: HabitData, id: string, name: string): HabitData {
  const clean = cleanName(name)
  if (!clean) return data
  return { ...data, habits: data.habits.map((h) => (h.id === id ? { ...h, name: clean } : h)) }
}

export function removeHabit(data: HabitData, id: string): HabitData {
  return { ...data, habits: data.habits.filter((h) => h.id !== id) }
}

export function moveHabit(data: HabitData, id: string, by: -1 | 1): HabitData {
  const habits = [...data.habits]
  const i = habits.findIndex((h) => h.id === id)
  const j = i + by
  if (i < 0 || j < 0 || j >= habits.length) return data
  ;[habits[i], habits[j]] = [habits[j], habits[i]]
  return { ...data, habits }
}

export function setWaterGoal(data: HabitData, goal: number): HabitData {
  if (!Number.isFinite(goal)) return data
  return { ...data, waterGoal: Math.max(1, Math.min(20, Math.round(goal))) }
}

// ---- Saving and loading ----

// Turns saved text back into data. Anything broken or missing falls back to defaults,
// so a bad save can never stop the app from opening.
export function parseData(text: string | null | undefined): HabitData {
  const fallback = defaultData()
  if (!text) return fallback
  try {
    const raw = JSON.parse(text)
    if (!raw || typeof raw !== 'object') return fallback
    const habits: Habit[] = Array.isArray(raw.habits)
      ? raw.habits
          .filter((h: any) => h && typeof h.id === 'string' && typeof h.name === 'string')
          .map((h: any) => ({ id: h.id, name: cleanName(h.name) }))
          .slice(0, MAX_HABITS)
      : fallback.habits
    const days: Record<string, DayLog> = {}
    if (raw.days && typeof raw.days === 'object') {
      for (const [key, d] of Object.entries<any>(raw.days)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !d) continue
        days[key] = {
          water: Number.isFinite(d.water) ? Math.max(0, d.water) : 0,
          done: Array.isArray(d.done) ? d.done.filter((x: unknown) => typeof x === 'string') : [],
        }
      }
    }
    const waterGoal = Number.isFinite(raw.waterGoal) ? raw.waterGoal : fallback.waterGoal
    return setWaterGoal({ version: 1, habits, waterGoal, days }, waterGoal)
  } catch {
    return fallback
  }
}

// Drops days older than about a year so storage stays small.
export function serializeData(data: HabitData, today: string = dayKey()): string {
  const [y, m, d] = today.split('-').map(Number)
  const cutoff = dayKey(new Date(y, m - 1, d - KEEP_DAYS))
  const days: Record<string, DayLog> = {}
  for (const [key, day] of Object.entries(data.days)) {
    if (key >= cutoff) days[key] = day
  }
  return JSON.stringify({ ...data, days })
}
