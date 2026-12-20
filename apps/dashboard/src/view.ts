// Builds the words shown on the glasses. No glasses code here either, so it can be tested.
// The glasses font only has some symbols. These are from Even's "useful characters" list:
//   ● ○  done / not done      ★  points      ━ ─  progress bar

import { getTextWidth, pxTruncate } from '@evenrealities/pretext'
import {
  type HabitData,
  getDay,
  isComplete,
  currentStreak,
  totalPoints,
  level,
} from './habits.ts'

const MAX_ROW = 64 // glasses list rows hold up to 64 characters

export function waterRow(data: HabitData, today: string): string {
  const { water } = getDay(data, today)
  const goal = data.waterGoal
  // Show one dot per glass when the goal is small enough to fit nicely.
  const dots = goal <= 10 ? ' ' + '●'.repeat(Math.min(water, goal)) + '○'.repeat(Math.max(0, goal - water)) : ''
  const extra = water > goal ? ' +' + (water - goal) : ''
  return `Water${dots}${extra} ${water}/${goal}`.slice(0, MAX_ROW)
}

// Rows for the list on the glasses. Row 0 is always water, then the stack in order.
export function listRows(data: HabitData, today: string): string[] {
  const day = getDay(data, today)
  const rows = [waterRow(data, today)]
  for (const habit of data.habits) {
    const mark = day.done.includes(habit.id) ? '●' : '○'
    rows.push(`${mark} ${habit.name}`.slice(0, MAX_ROW))
  }
  return rows
}

export const VISIBLE_ROWS = 7 // how many rows fit in the middle of the glasses screen

// The middle of the screen as text: a window of rows around the cursor,
// with ▶ marking the row a tap will act on.
export function bodyText(data: HabitData, today: string, cursor: number): string {
  return cursorWindow(listRows(data, today), cursor)
}

// Any list of rows as a scrolling window with a ▶ cursor (used by every tab).
export function cursorWindow(rows: string[], cursor: number): string {
  const at = clampCursor(cursor, rows.length)
  const top = Math.max(0, Math.min(at - Math.floor(VISIBLE_ROWS / 2), rows.length - VISIBLE_ROWS))
  return rows
    .slice(top, top + VISIBLE_ROWS)
    .map((row, i) => (top + i === at ? '▶ ' : '    ') + fitRow(row))
    .join('\n')
}

// Rows must stay on one line, or the cursor window would get out of step.
const ROW_WIDTH = 566 - Math.max(getTextWidth('▶ '), getTextWidth('    '))
export function fitRow(row: string): string {
  return pxTruncate(row, ROW_WIDTH)
}

export function clampCursor(cursor: number, rowCount: number): number {
  return Math.max(0, Math.min(cursor, rowCount - 1))
}

// The line at the top of the screen: progress, streak and points.
export function headerText(data: HabitData, today: string): string {
  const day = getDay(data, today)
  const streak = currentStreak(data, today)
  const points = totalPoints(data)
  const stats = `Streak ${streak}  ★${points}  Lv${level(points)}`
  if (isComplete(data, day)) return `Stack complete!  ${stats}`
  const steps = data.habits.length + 1 // +1 for water
  const doneSteps = data.habits.filter((h) => day.done.includes(h.id)).length + (day.water >= data.waterGoal ? 1 : 0)
  return `Stack ${doneSteps}/${steps}  ${stats}`
}

// GUESS: short help line, shown at the bottom of the glasses screen.
export const HELP_TEXT = 'Tap: log  Hold water: -1  Tap+hold: tabs'
