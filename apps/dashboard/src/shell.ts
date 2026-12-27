// The frame around every tab on the glasses: one header line, the main box and a help line.
// It also switches between tabs and sends taps, swipes and mic sound to the tab on screen.
//
// Switching tabs on the glasses: tap, then press and hold. The glasses open their
// menu, which lists the tabs (Even's docs: the system owns tap-then-hold for this menu).
// You can also switch from the phone screen.

import {
  type AudioEvent,
  type EvenAppBridge,
  type EvenHubEvent,
  CreateStartUpPageContainer,
  MenuContainerProperty,
  MenuItemProperty,
  OsEventTypeList,
  StartUpPageCreateResult,
  TextContainerProperty,
  TextContainerUpgrade,
} from '@evenrealities/even_hub_sdk'

export interface Screen {
  header: string
  body: string
  help: string
}

export interface Tab {
  id: string
  title: string // shown in the glasses menu, max 32 letters
  screen(): Screen
  handle(type: OsEventTypeList): void
  onAudio?(event: AudioEvent): void
  show?(): void // this tab came on screen
  hide?(): void // another tab took over (stop the mic, timers, ...)
}

const HEADER = { id: 1, name: 'header' }
const BODY = { id: 2, name: 'body' }
const HELP = { id: 3, name: 'help' }

// Inner width of the main box in pixels (576 minus padding and border on both sides).
export const BODY_WIDTH = 576 - 2 * (4 + 1)
export const BODY_LINES = 7

// Reads the event type. A single tap has the value 0, which arrives as
// "undefined", so an event that exists but has no type means "tap".
function typeOf(envelope?: { eventType?: OsEventTypeList }): OsEventTypeList | null {
  if (!envelope) return null
  return envelope.eventType ?? OsEventTypeList.CLICK_EVENT
}

export class Shell {
  private current: Tab
  private shown: Screen = { header: '', body: '', help: '' }
  private tabListeners: ((tab: Tab) => void)[] = []
  private bridge: EvenAppBridge
  private tabs: Tab[]

  constructor(bridge: EvenAppBridge, tabs: Tab[]) {
    this.bridge = bridge
    this.tabs = tabs
    this.current = tabs[0]
  }

  get tab(): Tab {
    return this.current
  }

  allTabs(): Tab[] {
    return this.tabs
  }

  async start(): Promise<void> {
    const screen = this.current.screen()
    const box = (id: typeof HEADER, y: number, height: number, content: string, extra = {}) =>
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
    const result = await this.bridge.createStartUpPageContainer(
      new CreateStartUpPageContainer({
        containerTotalNum: 3,
        textObject: [
          box(HEADER, 0, 40, screen.header),
          // The main box is the one that receives taps and swipes.
          box(BODY, 40, 212, screen.body, { isEventCapture: 1, borderWidth: 1, borderColor: 5, borderRadius: 6 }),
          box(HELP, 254, 34, screen.help, { textColor: 2 }), // dimmer than the main text
        ],
        menuObject: new MenuContainerProperty({
          menuItems: this.tabs.map((t, i) => new MenuItemProperty({ itemID: i + 1, itemName: t.title })),
        }),
      }),
    )
    if (result !== StartUpPageCreateResult.success) console.warn('Glasses page was not created:', result)
    this.shown = screen
    this.current.show?.()

    const unsubscribe = this.bridge.onEvenHubEvent((event) => {
      if (this.route(event) === 'exit') unsubscribe()
    })
  }

  switchTo(id: string): void {
    const next = this.tabs.find((t) => t.id === id)
    if (!next || next === this.current) return
    this.current.hide?.()
    this.current = next
    next.show?.()
    this.redraw()
    for (const listener of this.tabListeners) listener(next)
  }

  onTabChange(listener: (tab: Tab) => void): void {
    this.tabListeners.push(listener)
  }

  // Tabs call this after anything changes. Only parts that changed are sent.
  // Text boxes are updated in place, which is fast and doesn't flicker.
  redraw(): void {
    const screen = this.current.screen()
    for (const [part, id] of [
      ['header', HEADER],
      ['body', BODY],
      ['help', HELP],
    ] as const) {
      if (screen[part] !== this.shown[part]) {
        this.bridge.textContainerUpgrade(
          new TextContainerUpgrade({ containerID: id.id, containerName: id.name, content: screen[part] }),
        )
      }
    }
    this.shown = screen
  }

  private route(event: EvenHubEvent): 'exit' | void {
    if (event.audioEvent) {
      this.current.onAudio?.(event.audioEvent)
      return
    }
    if (event.menuItemClickEvent) {
      const tab = this.tabs[(event.menuItemClickEvent.itemID ?? 0) - 1]
      if (tab) this.switchTo(tab.id)
      return
    }
    const type = typeOf(event.textEvent) ?? typeOf(event.sysEvent)
    switch (type) {
      case null:
        return
      case OsEventTypeList.DOUBLE_CLICK_EVENT:
        this.bridge.shutDownPageContainer(1) // asks "exit?" on the glasses
        return
      case OsEventTypeList.SYSTEM_EXIT_EVENT:
      case OsEventTypeList.ABNORMAL_EXIT_EVENT:
        this.current.hide?.()
        return 'exit'
      case OsEventTypeList.FOREGROUND_ENTER_EVENT:
        this.redraw() // the date may have changed while the app was away
        return
      case OsEventTypeList.FOREGROUND_EXIT_EVENT:
        this.current.hide?.() // e.g. stop the mic while another app is on screen
        return
      default:
        this.current.handle(type)
    }
  }
}
