// Checks the habit rules on a computer. Run with: npm test --workspace dashboard
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  addHabit,
  addWater,
  bestStreak,
  currentStreak,
  dayKey,
  defaultData,
  isComplete,
  level,
  moveHabit,
  parseData,
  removeHabit,
  serializeData,
  setWaterGoal,
  toggleHabit,
  totalPoints,
  type HabitData,
} from '../src/habits.ts'
import { VISIBLE_ROWS, bodyText, clampCursor, headerText, listRows, waterRow } from '../src/view.ts'

// A day where everything in the default stack is done.
function completeDay(data: HabitData, key: string): HabitData {
  let d = addWater(data, key, data.waterGoal)
  for (const h of d.habits) d = toggleHabit(d, key, h.id)
  return d
}

test('dayKey uses local date with padding', () => {
  assert.equal(dayKey(new Date(2026, 0, 5)), '2026-01-05')
})

test('water goes up, down, never below zero', () => {
  let d = addWater(defaultData(), '2026-12-20', 2)
  assert.equal(d.days['2026-12-20'].water, 2)
  d = addWater(d, '2026-12-20', -5)
  assert.equal(d.days['2026-12-20'].water, 0)
})

test('toggling a habit twice unticks it', () => {
  let d = toggleHabit(defaultData(), '2026-12-20', 'brain')
  assert.deepEqual(d.days['2026-12-20'].done, ['brain'])
  d = toggleHabit(d, '2026-12-20', 'brain')
  assert.deepEqual(d.days['2026-12-20'].done, [])
})

test('a day is complete only with all habits and the water goal', () => {
  let d = defaultData()
  d = completeDay(d, '2026-12-20')
  assert.ok(isComplete(d, d.days['2026-12-20']))
  d = addWater(d, '2026-12-20', -1)
  assert.ok(!isComplete(d, d.days['2026-12-20']))
})

test('streak counts complete days in a row, across a month end', () => {
  let d = defaultData()
  for (const k of ['2026-11-29', '2026-11-30', '2026-12-01']) d = completeDay(d, k)
  // Today (12-02) not done yet: streak still shows yesterday's run.
  assert.equal(currentStreak(d, '2026-12-02'), 3)
  d = completeDay(d, '2026-12-02')
  assert.equal(currentStreak(d, '2026-12-02'), 4)
  // A missed day breaks it.
  assert.equal(currentStreak(d, '2026-12-04'), 0)
  assert.equal(bestStreak(d), 4)
})

test('best streak resets after a gap', () => {
  let d = defaultData()
  for (const k of ['2026-12-01', '2026-12-02', '2026-12-05']) d = completeDay(d, k)
  assert.equal(bestStreak(d), 2)
})

test('points and levels', () => {
  let d = completeDay(defaultData(), '2026-12-20')
  // 8 glasses x5 + 3 habits x10 + 25 bonus = 95
  assert.equal(totalPoints(d), 95)
  assert.equal(level(95), 1)
  d = addWater(d, '2026-12-20', 4) // extra glasses past the goal don't add points
  assert.equal(totalPoints(d), 95)
  assert.equal(level(100), 2)
})

test('editing the stack', () => {
  let d = addHabit(defaultData(), '   Meditate   5 min ')
  assert.equal(d.habits.at(-1)!.name, 'Meditate 5 min')
  assert.equal(addHabit(d, '   ').habits.length, d.habits.length)
  d = moveHabit(d, 'brain', 1)
  assert.equal(d.habits[1].id, 'brain')
  assert.equal(moveHabit(d, d.habits[0].id, -1), d) // can't move above the top
  d = removeHabit(d, 'brain')
  assert.ok(!d.habits.some((h) => h.id === 'brain'))
  assert.equal(setWaterGoal(d, 100).waterGoal, 20)
})

test('saved data round-trips, and broken data falls back to defaults', () => {
  const d = completeDay(defaultData(), '2026-12-20')
  assert.deepEqual(parseData(serializeData(d, '2026-12-20')), d)
  assert.deepEqual(parseData('not json'), defaultData())
  assert.deepEqual(parseData(''), defaultData())
  assert.equal(parseData('{"days":{"bad":1},"waterGoal":"x"}').waterGoal, 8)
})

test('old days are dropped when saving', () => {
  let d = addWater(defaultData(), '2024-01-01', 1)
  d = addWater(d, '2026-12-20', 1)
  const saved = parseData(serializeData(d, '2026-12-20'))
  assert.deepEqual(Object.keys(saved.days), ['2026-12-20'])
})

test('glasses rows and header', () => {
  let d = addWater(defaultData(), '2026-12-20', 3)
  d = toggleHabit(d, '2026-12-20', 'brain')
  assert.deepEqual(listRows(d, '2026-12-20'), [
    'Water ●●●○○○○○ 3/8',
    '● Brain training',
    '○ Workout',
    '○ Neuroscience course 30 min',
  ])
  assert.match(headerText(d, '2026-12-20'), /^Stack 1\/4 {2}Streak 0 {2}★25 {2}Lv1$/)
  d = completeDay(defaultData(), '2026-12-20')
  assert.match(headerText(d, '2026-12-20'), /^Stack complete!/)
  // Big goals switch to numbers only, so the row stays short.
  assert.equal(waterRow(setWaterGoal(d, 12), '2026-12-20'), 'Water 8/12')
  for (const row of listRows(addHabit(d, 'x'.repeat(200)), '2026-12-20')) assert.ok(row.length <= 64)
})

test('glasses cursor and scrolling window', () => {
  let d = defaultData()
  assert.equal(bodyText(d, '2026-12-20', 1).split('\n')[1], '▶ ○ Brain training')
  for (let i = 0; i < 10; i++) d = addHabit(d, `Habit ${i}`)
  // 14 rows, only 7 shown; the cursor stays visible near the middle.
  const lines = bodyText(d, '2026-12-20', 9).split('\n')
  assert.equal(lines.length, VISIBLE_ROWS)
  assert.equal(lines.filter((l) => l.startsWith('▶')).length, 1)
  assert.equal(lines[3], '▶ ○ Habit 5')
  // At the very end the window stops at the last row.
  assert.equal(bodyText(d, '2026-12-20', 99).split('\n').at(-1), '▶ ○ Habit 9')
  assert.equal(clampCursor(-3, 14), 0)
})
