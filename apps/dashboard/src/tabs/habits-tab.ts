// Habits tab on the glasses.
//
//   Stack 2/4  Streak 3  ★120  Lv2
//   ▶ Water ●●●○○○○○ 3/8
//       ● Brain training
//       ○ Workout
//
// Controls (glasses arm or R1 ring):
//   - Swipe up / down: move the ▶ cursor.
//   - Tap on "Water": +1 glass.   Tap on a habit: tick it (tap again to untick).
//   - Press and hold on "Water": take one glass away (for mis-taps).
//
// Why a text box and not the glasses' built-in list: we tested in the simulator and
// the built-in list jumps back to the top every time it changes, and press-and-hold
// doesn't say which row it was on. Drawing our own cursor fixes both.

import { OsEventTypeList } from '@evenrealities/even_hub_sdk'
import { type HabitData, addWater, dayKey, toggleHabit } from '../habits.ts'
import { HELP_TEXT, bodyText, clampCursor, headerText, listRows } from '../view.ts'
import type { Store } from '../store.ts'
import type { Tab } from '../shell.ts'

export function habitsTab(store: Store<HabitData>, redraw: () => void): Tab {
  let cursor = 0
  const rowCount = () => listRows(store.get(), dayKey()).length
  const move = (by: number) => {
    cursor = clampCursor(cursor + by, rowCount())
    redraw()
  }

  return {
    id: 'habits',
    title: 'Habits',
    screen() {
      const data = store.get()
      const today = dayKey()
      cursor = clampCursor(cursor, rowCount()) // a habit may have been deleted on the phone
      return { header: headerText(data, today), body: bodyText(data, today, cursor), help: HELP_TEXT }
    },
    handle(type) {
      switch (type) {
        case OsEventTypeList.SCROLL_TOP_EVENT: // swipe up
          return move(-1)
        case OsEventTypeList.SCROLL_BOTTOM_EVENT: // swipe down
          return move(1)
        case OsEventTypeList.CLICK_EVENT: {
          if (cursor === 0) return store.update((d) => addWater(d, dayKey(), 1))
          const habit = store.get().habits[cursor - 1]
          if (habit) store.update((d) => toggleHabit(d, dayKey(), habit.id))
          return
        }
        case OsEventTypeList.LONG_PRESS_EVENT:
          if (cursor === 0) store.update((d) => addWater(d, dayKey(), -1))
          return
      }
    },
  }
}
