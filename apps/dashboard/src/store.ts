// Keeps one kind of saved data (habits, scripts, ...) in one place, saves it on the
// phone, and tells the glasses and the phone screen whenever it changes.

import type { EvenAppBridge } from '@evenrealities/even_hub_sdk'

type Listener<T> = (data: T) => void

export interface StoreOptions<T> {
  key: string // name it's saved under, like "habits-v1"
  parse: (text: string) => T // must never throw: fall back to defaults instead
  serialize: (data: T) => string
}

export class Store<T> {
  private listeners: Listener<T>[] = []
  private bridge: EvenAppBridge
  private options: StoreOptions<T>
  private data: T

  private constructor(bridge: EvenAppBridge, options: StoreOptions<T>, data: T) {
    this.bridge = bridge
    this.options = options
    this.data = data
  }

  // Uses the Even app's storage, which survives the app being closed
  // (the docs say normal browser storage can get wiped).
  static async load<T>(bridge: EvenAppBridge, options: StoreOptions<T>): Promise<Store<T>> {
    let saved = ''
    try {
      saved = await bridge.getLocalStorage(options.key)
    } catch (err) {
      console.warn(`Could not read ${options.key} from the Even app`, err)
    }
    // Backup copy in the web page's own storage, in case the Even app's copy is empty.
    if (!saved) saved = backupRead(options.key)
    console.log(saved ? `Loaded ${options.key}` : `No saved ${options.key} yet, using defaults`)
    return new Store(bridge, options, options.parse(saved))
  }

  get(): T {
    return this.data
  }

  onChange(listener: Listener<T>): void {
    this.listeners.push(listener)
  }

  // Every change goes through here: update, save straight away, redraw.
  update(change: (data: T) => T): void {
    const next = change(this.data)
    if (next === this.data) return
    this.data = next
    const text = this.options.serialize(next)
    this.bridge.setLocalStorage(this.options.key, text).catch((err) => {
      console.warn(`Could not save ${this.options.key} to the Even app`, err)
    })
    backupWrite(this.options.key, text)
    for (const listener of this.listeners) listener(next)
  }

  // Redraw without changing anything (used when the date rolls over).
  refresh(): void {
    for (const listener of this.listeners) listener(this.data)
  }
}

function backupRead(key: string): string {
  try {
    return window.localStorage.getItem(key) ?? ''
  } catch {
    return ''
  }
}

function backupWrite(key: string, text: string): void {
  try {
    window.localStorage.setItem(key, text)
  } catch {
    // Storage can be switched off in some web views. The Even app copy still works.
  }
}
