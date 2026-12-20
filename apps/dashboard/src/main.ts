// Realities Dashboard. Tabs so far: Habits, Teleprompter and Reminders.
// Later tabs (reminders, WHOOP, news, email) plug in the same way.

import { waitForEvenAppBridge } from '@evenrealities/even_hub_sdk'
import { Store } from './store.ts'
import { Shell } from './shell.ts'
import { parseData, serializeData, dayKey } from './habits.ts'
import { parseScripts, serializeScripts } from './prompter.ts'
import { parseReminders, rollWeek, serializeReminders } from './reminders.ts'
import { habitsTab } from './tabs/habits-tab.ts'
import { prompterTab } from './tabs/prompter-tab.ts'
import { remindersTab } from './tabs/reminders-tab.ts'
import { habitsPage } from './phone/habits-page.ts'
import { scriptsPage } from './phone/scripts-page.ts'
import { remindersPage } from './phone/reminders-page.ts'
import { button, el } from './phone/dom.ts'

// Wait until the Even app is ready. Always do this before any other SDK call.
const bridge = await waitForEvenAppBridge()
const habits = await Store.load(bridge, { key: 'habits-v1', parse: parseData, serialize: (d) => serializeData(d) })
const scripts = await Store.load(bridge, { key: 'scripts-v1', parse: parseScripts, serialize: serializeScripts })
const reminders = await Store.load(bridge, {
  key: 'reminders-v1',
  parse: (t) => parseReminders(t),
  serialize: serializeReminders,
})

// ---- Glasses ----
const redrawGlasses = () => shell.redraw()
const prompter = prompterTab(bridge, scripts, redrawGlasses)
const shell = new Shell(bridge, [habitsTab(habits, redrawGlasses), prompter, remindersTab(reminders, redrawGlasses)])
habits.onChange(redrawGlasses)
scripts.onChange(redrawGlasses)
reminders.onChange(redrawGlasses)

// ---- Phone ----
const root = document.getElementById('app')!
let phoneTab = 'habits'
const drawPhone = () => {
  const nav = el(
    'nav',
    { className: 'tabs' },
    ...shell.allTabs().map((t) => {
      const b = button(t.title, () => {
        phoneTab = t.id
        shell.switchTo(t.id) // the glasses follow the phone
        drawPhone()
      })
      b.classList.toggle('active', t.id === phoneTab)
      return b
    }),
  )
  const page =
    phoneTab === 'prompter'
      ? scriptsPage(
          scripts,
          {
            showOnGlasses: (id) => {
              shell.switchTo('prompter')
              prompter.open(id)
            },
          },
          drawPhone,
        )
      : phoneTab === 'reminders'
        ? remindersPage(reminders)
        : habitsPage(habits)
  root.replaceChildren(nav, ...page)
}
// The phone follows the glasses too, when you switch tabs from the glasses menu.
shell.onTabChange((tab) => {
  phoneTab = tab.id
  drawPhone()
})
habits.onChange(() => phoneTab === 'habits' && drawPhone())
scripts.onChange(() => phoneTab === 'prompter' && drawPhone())
reminders.onChange(() => phoneTab === 'reminders' && drawPhone())
drawPhone()

await shell.start()

// If the app stays open past midnight, start a fresh day (and maybe a fresh week) on screen.
let shownDay = dayKey()
setInterval(() => {
  if (dayKey() !== shownDay) {
    shownDay = dayKey()
    reminders.update((d) => rollWeek(d))
    habits.refresh()
    reminders.refresh()
  }
}, 60_000)
