// Teleprompter tab on the glasses.
//
// Two screens:
//   1. Script list:  swipe to pick, tap to open.
//   2. Reading:      the script moves up while you talk and waits when you stop.
//        - Tap: pause / start listening again
//        - Swipe down / up: skip ahead / go back one line
//        - Press and hold: back to the script list
//
// The mic only runs while a script is open and not paused.

import { AudioInputSource, OsEventTypeList, type AudioEvent, type EvenAppBridge } from '@evenrealities/even_hub_sdk'
import { getTextWidth } from '@evenrealities/pretext'
import {
  type Line,
  type ScriptData,
  VoiceDetector,
  lineAt,
  loudness,
  wordsFor,
  wrapScript,
} from '../prompter.ts'
import { BODY_LINES, BODY_WIDTH, type Tab } from '../shell.ts'
import { fitRow } from '../view.ts'
import type { Store } from '../store.ts'

const MARK = '▶ '
const SPACE = '    '
const INDENT = Math.max(getTextWidth(MARK), getTextWidth(SPACE))
const LINES_BEFORE = 1 // how many already-read lines stay on screen for context

type Mode = { kind: 'list' } | { kind: 'read'; scriptId: string }

export interface PrompterTab extends Tab {
  open(scriptId: string): void
}

export function prompterTab(bridge: EvenAppBridge, store: Store<ScriptData>, redraw: () => void): PrompterTab {
  let mode: Mode = { kind: 'list' }
  // Which script is highlighted in the list. Starts on the first one for today, if
  // titles have dates like "Mon Dec 28 · ...".
  let cursor = Math.max(0, store.get().scripts.findIndex((s) => new RegExp(`\\b${todayLabel()}\\b`).test(s.title)))
  let lines: Line[] = []
  let wordPos = 0 // how far through the script, in words (can be a fraction)
  let listening = false
  let talking = false
  let lastAudioAt = 0
  let voice = new VoiceDetector()
  let micProblem = false

  const script = () => {
    const m = mode
    return m.kind === 'read' ? store.get().scripts.find((s) => s.id === m.scriptId) : undefined
  }
  const totalWords = () => (lines.length ? lines[lines.length - 1].firstWord + lines[lines.length - 1].words : 0)

  const mic = async (on: boolean) => {
    if (on === listening) return
    listening = on
    talking = false
    lastAudioAt = 0
    let ok = false
    try {
      ok = await bridge.audioControl(on, AudioInputSource.Glasses)
    } catch (err) {
      console.warn('Glasses mic error', err)
    }
    if (on) {
      micProblem = !ok
      if (!ok) {
        console.warn('Glasses mic did not start')
        listening = false
      }
      redraw()
    }
  }

  const open = (scriptId: string) => {
    const found = store.get().scripts.find((s) => s.id === scriptId)
    if (!found) return
    mode = { kind: 'read', scriptId }
    lines = wrapScript(found.text, BODY_WIDTH - INDENT, getTextWidth)
    wordPos = 0
    voice = new VoiceDetector()
    void mic(true)
    redraw()
  }

  const backToList = () => {
    void mic(false)
    mode = { kind: 'list' }
    redraw()
  }

  const jumpLines = (by: number) => {
    const target = Math.max(0, Math.min(lines.length - 1, lineAt(lines, wordPos) + by))
    wordPos = lines[target]?.firstWord ?? 0
    redraw()
  }

  // If a script is edited or deleted on the phone while it's open.
  store.onChange(() => {
    if (mode.kind !== 'read') return
    const found = script()
    if (!found) return backToList()
    const line = lineAt(lines, wordPos)
    lines = wrapScript(found.text, BODY_WIDTH - INDENT, getTextWidth)
    wordPos = lines[Math.min(line, lines.length - 1)]?.firstWord ?? 0
  })

  const listScreen = () => {
    const scripts = store.get().scripts
    if (!scripts.length) {
      return {
        header: 'Teleprompter',
        body: 'No scripts yet.\nAdd one on your phone, in the Teleprompter tab.',
        help: 'Tap+hold: tabs',
      }
    }
    cursor = Math.max(0, Math.min(cursor, scripts.length - 1))
    const top = Math.max(0, Math.min(cursor - Math.floor(BODY_LINES / 2), scripts.length - BODY_LINES))
    const body = scripts
      .slice(top, top + BODY_LINES)
      .map((s, i) => (top + i === cursor ? MARK : SPACE) + fitRow(s.title))
      .join('\n')
    return { header: `Teleprompter  ${scripts.length} script${scripts.length === 1 ? '' : 's'}`, body, help: 'Tap: open  Tap+hold: tabs' }
  }

  const readScreen = () => {
    const found = script()
    const current = lineAt(lines, wordPos)
    const done = totalWords() > 0 && wordPos >= totalWords()
    const status = done ? 'The end' : micProblem ? 'Mic off, swipe to scroll' : !listening ? 'Paused' : talking ? 'Talking' : 'Listening'
    const first = Math.max(0, current - LINES_BEFORE)
    const shown = lines.slice(first, first + BODY_LINES).map((l, i) => (first + i === current ? MARK : SPACE) + l.text)
    if (done) shown.push(SPACE + '- End -')
    const percent = totalWords() ? Math.round((Math.min(wordPos, totalWords()) / totalWords()) * 100) : 0
    return {
      header: `${found?.title ?? 'Script'}  ${status}  ${percent}%`,
      body: shown.slice(0, BODY_LINES).join('\n'),
      help: 'Tap: pause  Swipe: line  Hold: list',
    }
  }

  return {
    id: 'prompter',
    title: 'Teleprompter',
    open,
    screen: () => (mode.kind === 'read' ? readScreen() : listScreen()),
    hide: () => void mic(false),
    handle(type) {
      if (mode.kind === 'list') {
        const count = store.get().scripts.length
        if (type === OsEventTypeList.SCROLL_TOP_EVENT) cursor = Math.max(0, cursor - 1)
        else if (type === OsEventTypeList.SCROLL_BOTTOM_EVENT) cursor = Math.min(count - 1, cursor + 1)
        else if (type === OsEventTypeList.CLICK_EVENT && count) return open(store.get().scripts[cursor].id)
        redraw()
        return
      }
      switch (type) {
        case OsEventTypeList.CLICK_EVENT:
          if (wordPos >= totalWords()) wordPos = 0 // at the end, tap starts over
          void mic(!listening).then(redraw)
          return
        case OsEventTypeList.SCROLL_BOTTOM_EVENT:
          return jumpLines(1)
        case OsEventTypeList.SCROLL_TOP_EVENT:
          return jumpLines(-1)
        case OsEventTypeList.LONG_PRESS_EVENT:
          return backToList()
      }
    },
    onAudio(event: AudioEvent) {
      if (mode.kind !== 'read' || !listening) return
      const now = performance.now()
      const gap = lastAudioAt ? Math.min(now - lastAudioAt, 500) : 0 // ignore long gaps (app was paused)
      lastAudioAt = now
      // The glasses can tell your voice from other people's. Only yours moves the script.
      const mine = event.speakerRole !== 'other'
      const nowTalking = mine && voice.feed(loudness(event.audioPcm), now)
      const before = lineAt(lines, wordPos)
      if (nowTalking) wordPos = Math.min(totalWords(), wordPos + wordsFor(gap, store.get().wpm))
      if (wordPos >= totalWords()) void mic(false) // finished: stop listening
      // Only send to the glasses when something you can see changed.
      if (nowTalking !== talking || lineAt(lines, wordPos) !== before || !listening) {
        talking = nowTalking
        redraw()
      }
    },
  }
}

// Today as it's written in script titles, like "Dec 28".
function todayLabel(now: Date = new Date()): string {
  return `${now.toLocaleString('en-US', { month: 'short' })} ${now.getDate()}`
}
