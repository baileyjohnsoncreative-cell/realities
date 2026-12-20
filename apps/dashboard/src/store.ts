// Keeps the habit data in one place, saves it on the phone, and tells the
// glasses and the phone screen whenever it changes.

import type { EvenAppBridge } from '@evenrealities/even_hub_sdk'
import { type HabitData, dayKey, parseData, serializeData } from './habits.ts'

const STORAGE_KEY = 'habits-v1'

type Listener = (data: HabitData) => void

export class HabitStore {
  private data: HabitData
  private listeners: Listener[] = []

  private constructor(
    private bridge: EvenAppBridge,
    data: HabitData,
  ) {
    this.data = data
  }

  // Uses the Even app's storage, which survives the app being closed
  // (the docs say normal browser storage can get wiped).
  static async load(bridge: EvenAppBridge): Promise<HabitStore> {
    let saved = ''
    try {
      saved = await bridge.getLocalStorage(STORAGE_KEY)
    } catch (err) {
      console.warn('Could not read habits from the Even app', err)
    }
    // Backup copy in the web page's own storage, in case the Even app's copy is empty.
    if (!saved) saved = backupRead()
    console.log(saved ? 'Loaded saved habits' : 'No saved habits yet, using the starter stack')
    return new HabitStore(bridge, parseData(saved))
  }

  get(): HabitData {
    return this.data
  }

  today(): string {
    return dayKey()
  }

  onChange(listener: Listener): void {
    this.listeners.push(listener)
  }

  // Every change goes through here: update, save straight away, redraw.
  update(change: (data: HabitData, today: string) => HabitData): void {
    const next = change(this.data, this.today())
    if (next === this.data) return
    this.data = next
    const text = serializeData(next)
    this.bridge.setLocalStorage(STORAGE_KEY, text).catch((err) => {
      console.warn('Could not save habits to the Even app', err)
    })
    backupWrite(text)
    for (const listener of this.listeners) listener(next)
  }

  // Redraw without changing anything (used when the date rolls over).
  refresh(): void {
    for (const listener of this.listeners) listener(this.data)
  }
}

function backupRead(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

function backupWrite(text: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, text)
  } catch {
    // Storage can be switched off in some web views. The Even app copy still works.
  }
}
