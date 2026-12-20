// Hello G2: your first Even Realities app.
//
// What it does on the glasses:
//   - Shows a welcome message.
//   - Tap (on the glasses or the R1 ring) to count taps.
//   - It also shows WHERE the tap came from: right arm, left arm or R1 ring.
//   - Double-tap to close the app.
//
// Based on the MIT-licensed "minimal" template from
// https://github.com/even-realities/evenhub-templates

import {
  waitForEvenAppBridge,
  TextContainerProperty,
  CreateStartUpPageContainer,
  TextContainerUpgrade,
  OsEventTypeList,
  EventSourceType,
  StartUpPageCreateResult,
} from '@evenrealities/even_hub_sdk'

const HELP = 'Tap to count. Double-tap to exit.'

// Wait until the Even app is ready. Always do this before any other SDK call.
const bridge = await waitForEvenAppBridge()

// One text box that fills the whole glasses screen (576 x 288 pixels).
const mainText = new TextContainerProperty({
  xPosition: 0,
  yPosition: 0,
  width: 576,
  height: 288,
  borderWidth: 0,
  borderColor: 5,
  paddingLength: 4,
  containerID: 1,
  containerName: 'main',
  content: `Hello from Realities!\n${HELP}`,
  isEventCapture: 1, // this box receives taps and scrolls
})

const result = await bridge.createStartUpPageContainer(
  new CreateStartUpPageContainer({
    containerTotalNum: 1,
    textObject: [mainText],
  }),
)
console.log('Page created:', result === StartUpPageCreateResult.success ? 'success' : `failed (${result})`)

// Turns the SDK's "where did this input come from" value into plain words.
function describeSource(source?: EventSourceType): string {
  switch (source) {
    case EventSourceType.TOUCH_EVENT_FROM_RING:
      return 'R1 ring'
    case EventSourceType.TOUCH_EVENT_FROM_GLASSES_R:
      return 'right arm'
    case EventSourceType.TOUCH_EVENT_FROM_GLASSES_L:
      return 'left arm'
    default:
      return 'glasses'
  }
}

// Reads the event type out of one event envelope.
// A single tap (CLICK_EVENT) has the value 0, which arrives as "undefined",
// so an envelope that exists but has no type means "tap".
function eventTypeOf(envelope?: { eventType?: OsEventTypeList }): OsEventTypeList | null {
  if (!envelope) return null
  return envelope.eventType ?? OsEventTypeList.CLICK_EVENT
}

let taps = 0
const unsubscribe = bridge.onEvenHubEvent((event) => {
  const sysType = eventTypeOf(event.sysEvent)
  const textType = eventTypeOf(event.textEvent)

  // Double-tap always closes the app, so the user can never get stuck.
  if (sysType === OsEventTypeList.DOUBLE_CLICK_EVENT || textType === OsEventTypeList.DOUBLE_CLICK_EVENT) {
    bridge.shutDownPageContainer(1)
    return
  }

  if (sysType === OsEventTypeList.CLICK_EVENT || textType === OsEventTypeList.CLICK_EVENT) {
    taps += 1
    const from = describeSource(event.sysEvent?.eventSource)
    bridge.textContainerUpgrade(
      new TextContainerUpgrade({
        containerID: 1,
        containerName: 'main',
        content: `Taps: ${taps}\nLast tap: ${from}\n${HELP}`,
      }),
    )
    return
  }

  if (sysType === OsEventTypeList.SYSTEM_EXIT_EVENT || sysType === OsEventTypeList.ABNORMAL_EXIT_EVENT) {
    unsubscribe()
  }
})
