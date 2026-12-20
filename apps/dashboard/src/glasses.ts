// Everything that draws on the glasses and listens to taps.
//
// Screen layout (576 x 288 pixels):
//   ┌ header: "Stack 2/4  Streak 3  ★120  Lv2" ┐
//   │ ▶ Water ●●●○○○○○ 3/8                      │
//   │     ● Brain training                      │
//   │     ○ Workout                             │
//   └ help line                                 ┘
//
// Controls (glasses arm or R1 ring):
//   - Swipe up / down: move the ▶ cursor.
//   - Tap on "Water": +1 glass.   Tap on a habit: tick it (tap again to untick).
//   - Press and hold on "Water": take one glass away (for mis-taps).
//   - Double-tap: close the app.
//
// Why a text box and not the glasses' built-in list: we tested in the simulator and
// the built-in list jumps back to the top every time it changes, and press-and-hold
// doesn't say which row it was on. Drawing our own cursor fixes both.

import {
  type EvenAppBridge,
  type EvenHubEvent,
  TextContainerProperty,
  CreateStartUpPageContainer,
  TextContainerUpgrade,
  OsEventTypeList,
  StartUpPageCreateResult,
} from '@evenrealities/even_hub_sdk'
import { addWater, toggleHabit } from './habits.ts'
import { HELP_TEXT, bodyText, clampCursor, headerText, listRows } from './view.ts'
import type { HabitStore } from './store.ts'

const HEADER = { id: 1, name: 'header' }
const BODY = { id: 2, name: 'habits' }
const HELP = { id: 3, name: 'help' }

// Reads the event type. A single tap has the value 0, which arrives as
// "undefined", so an event that exists but has no type means "tap".
function typeOf(envelope?: { eventType?: OsEventTypeList }): OsEventTypeList | null {
  if (!envelope) return null
  return envelope.eventType ?? OsEventTypeList.CLICK_EVENT
}

export async function startGlasses(bridge: EvenAppBridge, store: HabitStore): Promise<void> {
  let cursor = 0
  const rowCount = () => listRows(store.get(), store.today()).length

  const box = (id: { id: number; name: string }, y: number, height: number, content: string, extra = {}) =>
    new TextContainerProperty({
      xPosition: 0,
      yPosition: y,
      width: 576,
      height,
      borderWidth: 0,
      paddingLength: 4,
      containerID: id.id,
      containerName: id.name,
      content,
      isEventCapture: 0,
      ...extra,
    })

  const data = store.get()
  const today = store.today()
  const result = await bridge.createStartUpPageContainer(
    new CreateStartUpPageContainer({
      containerTotalNum: 3,
      textObject: [
        box(HEADER, 0, 40, headerText(data, today)),
        // The middle box is the one that receives taps and swipes.
        box(BODY, 40, 212, bodyText(data, today, cursor), {
          isEventCapture: 1,
          borderWidth: 1,
          borderColor: 5,
          borderRadius: 6,
        }),
        box(HELP, 254, 34, HELP_TEXT, { textColor: 2 }), // dimmer than the main text
      ],
    }),
  )
  if (result !== StartUpPageCreateResult.success) {
    console.warn('Glasses page was not created:', result)
  }

  // Text boxes can be updated in place, which is fast and doesn't flicker.
  const setText = (id: { id: number; name: string }, content: string) =>
    bridge.textContainerUpgrade(new TextContainerUpgrade({ containerID: id.id, containerName: id.name, content }))

  let shownHeader = ''
  let shownBody = ''
  const draw = () => {
    const data = store.get()
    const today = store.today()
    cursor = clampCursor(cursor, rowCount()) // a habit may have been deleted on the phone
    const header = headerText(data, today)
    const body = bodyText(data, today, cursor)
    if (header !== shownHeader) setText(HEADER, (shownHeader = header))
    if (body !== shownBody) setText(BODY, (shownBody = body))
  }
  shownHeader = headerText(data, today)
  shownBody = bodyText(data, today, cursor)
  store.onChange(draw)

  const unsubscribe = bridge.onEvenHubEvent((event: EvenHubEvent) => {
    const type = typeOf(event.textEvent) ?? typeOf(event.sysEvent)

    switch (type) {
      case OsEventTypeList.DOUBLE_CLICK_EVENT:
        bridge.shutDownPageContainer(1) // asks "exit?" on the glasses
        return
      case OsEventTypeList.SYSTEM_EXIT_EVENT:
      case OsEventTypeList.ABNORMAL_EXIT_EVENT:
        unsubscribe()
        return
      case OsEventTypeList.FOREGROUND_ENTER_EVENT:
        store.refresh() // the date may have changed while the app was away
        return
      case OsEventTypeList.SCROLL_TOP_EVENT: // swipe up
        cursor = clampCursor(cursor - 1, rowCount())
        draw()
        return
      case OsEventTypeList.SCROLL_BOTTOM_EVENT: // swipe down
        cursor = clampCursor(cursor + 1, rowCount())
        draw()
        return
      case OsEventTypeList.CLICK_EVENT: {
        if (cursor === 0) {
          store.update((d, t) => addWater(d, t, 1))
        } else {
          const habit = store.get().habits[cursor - 1]
          if (habit) store.update((d, t) => toggleHabit(d, t, habit.id))
        }
        return
      }
      case OsEventTypeList.LONG_PRESS_EVENT:
        if (cursor === 0) store.update((d, t) => addWater(d, t, -1))
        return
    }
  })
}
