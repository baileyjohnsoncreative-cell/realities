// Realities Dashboard: step 1 is the habit tracker.
// Later tabs (teleprompter, reminders, news, email) will plug in here.

import { waitForEvenAppBridge } from '@evenrealities/even_hub_sdk'
import { HabitStore } from './store.ts'
import { startGlasses } from './glasses.ts'
import { startPhone } from './phone.ts'

// Wait until the Even app is ready. Always do this before any other SDK call.
const bridge = await waitForEvenAppBridge()
const store = await HabitStore.load(bridge)

startPhone(document.getElementById('app')!, store)
await startGlasses(bridge, store)

// If the app stays open past midnight, start a fresh day on screen.
let shownDay = store.today()
setInterval(() => {
  if (store.today() !== shownDay) {
    shownDay = store.today()
    store.refresh()
  }
}, 60_000)
