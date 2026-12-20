// Weekly reminders tab on the glasses.
//
//   This week 2/6 done  Today 2
//   ▶ ○ Send invoices  today
//       ○ Book venue  late
//       ○ Call the printer  Thu
//       ● Plan posts
//
// Controls: swipe to move the ▶ cursor, tap to tick a reminder off (tap again to undo).

import { OsEventTypeList } from '@evenrealities/even_hub_sdk'
import {
  type ReminderData,
  DAY_FULL,
  dueToday,
  isPlanningDay,
  reminderRow,
  sortedForGlasses,
  toggleReminder,
  weekday,
} from '../reminders.ts'
import { clampCursor, cursorWindow } from '../view.ts'
import type { Store } from '../store.ts'
import type { Tab } from '../shell.ts'

export function remindersTab(store: Store<ReminderData>, redraw: () => void): Tab {
  let cursor = 0
  const rows = () => sortedForGlasses(store.get(), weekday())

  return {
    id: 'reminders',
    title: 'Reminders',
    screen() {
      const data = store.get()
      const today = weekday()
      const list = rows()
      cursor = clampCursor(cursor, list.length)
      const done = data.items.filter((r) => r.done).length
      const header = isPlanningDay(data, today)
        ? `${DAY_FULL[today]}: plan your week on your phone`
        : `This week ${done}/${data.items.length} done  Today ${dueToday(data, today)}`
      const body = list.length
        ? cursorWindow(
            list.map((r) => reminderRow(r, today, data.planningDay)),
            cursor,
          )
        : 'No reminders this week.\nAdd them on your phone, in the Reminders tab.'
      return { header, body, help: 'Tap: done  Tap+hold: tabs' }
    },
    handle(type) {
      const list = rows()
      if (type === OsEventTypeList.SCROLL_TOP_EVENT) cursor = clampCursor(cursor - 1, list.length)
      else if (type === OsEventTypeList.SCROLL_BOTTOM_EVENT) cursor = clampCursor(cursor + 1, list.length)
      else if (type === OsEventTypeList.CLICK_EVENT && list[cursor]) {
        const id = list[cursor].id
        return store.update((d) => toggleReminder(d, id))
      } else return
      redraw()
    },
  }
}
