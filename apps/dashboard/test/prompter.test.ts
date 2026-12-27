// Checks the teleprompter rules on a computer. Run with: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getTextWidth } from '@evenrealities/pretext'
import {
  VOICE,
  VoiceDetector,
  addScript,
  defaultScripts,
  lineAt,
  loudness,
  parseScripts,
  readingTime,
  removeScript,
  serializeScripts,
  setWpm,
  updateScript,
  wordsFor,
  wrapScript,
} from '../src/prompter.ts'
import { BODY_WIDTH } from '../src/shell.ts'
import { HELP_TEXT } from '../src/view.ts'

// Makes a chunk of 16-bit sound where every sample has the same size.
function chunk(amplitude: number, samples = 160): Uint8Array {
  const bytes = new Uint8Array(samples * 2)
  const view = new DataView(bytes.buffer)
  for (let i = 0; i < samples; i++) view.setInt16(i * 2, i % 2 ? amplitude : -amplitude, true)
  return bytes
}

test('loudness of a sound chunk', () => {
  assert.equal(loudness(chunk(1000)), 1000)
  assert.equal(loudness(new Uint8Array(0)), 0)
})

test('voice detector: quiet room, then talking, then a pause', () => {
  const v = new VoiceDetector()
  let t = 0
  for (let i = 0; i < 50; i++) assert.equal(v.feed(150, (t += 10)), false) // room noise
  assert.equal(v.feed(2000, (t += 10)), true) // you start talking
  assert.equal(v.feed(150, (t += 100)), true) // short gap between words still counts
  assert.equal(v.feed(150, (t += VOICE.holdMs + 1)), false) // you stopped
})

test('voice detector ignores a loud but steady room', () => {
  const v = new VoiceDetector()
  let t = 0
  for (let i = 0; i < 1500; i++) v.feed(900, (t += 10)) // e.g. a fan, for 15 seconds
  assert.equal(v.feed(900, (t += VOICE.holdMs + 10)), false)
  assert.equal(v.feed(5000, (t += 10)), true)
})

test('speaking speed turns time into words', () => {
  assert.equal(wordsFor(60000, 140), 140)
  assert.equal(wordsFor(-5, 140), 0)
})

test('wrapping keeps every line inside the glasses width and counts words', () => {
  const text = defaultScripts().scripts[0].text + '\n\nSecond paragraph here.'
  const lines = wrapScript(text, BODY_WIDTH, getTextWidth)
  assert.ok(lines.length > 3)
  for (const l of lines) assert.ok(getTextWidth(l.text) <= BODY_WIDTH, l.text)
  const total = text.split(/\s+/).filter(Boolean).length
  const last = lines.at(-1)!
  assert.equal(last.firstWord + last.words, total)
  assert.equal(last.text, 'Second paragraph here.')
  assert.equal(lineAt(lines, 0), 0)
  assert.equal(lineAt(lines, last.firstWord + 1), lines.length - 1)
})

test('editing scripts and saving them', () => {
  let d = addScript(defaultScripts(), '  My   talk ', 'Hello there')
  const mine = d.scripts.at(-1)!
  assert.equal(mine.title, 'My talk')
  assert.equal(addScript(d, 'Empty', '   ').scripts.length, d.scripts.length)
  d = updateScript(d, mine.id, 'Renamed', 'New words')
  assert.equal(d.scripts.at(-1)!.text, 'New words')
  d = setWpm(d, 1000)
  assert.equal(d.wpm, 250)
  assert.deepEqual(parseScripts(serializeScripts(d)), d)
  assert.deepEqual(parseScripts('oops'), defaultScripts())
  assert.equal(removeScript(d, mine.id).scripts.length, 1)
  assert.equal(readingTime('one two three', 140), 'under 1 min')
})

test('help lines fit on the glasses', () => {
  for (const help of [HELP_TEXT, 'Tap: pause  Swipe: line  Hold: list', 'Tap: open  Tap+hold: tabs']) {
    assert.ok(getTextWidth(help) <= 566, `${help} is ${getTextWidth(help)}px`)
  }
})

test('a pasted script pack splits into scripts, and pasting again replaces them', async () => {
  const { importPack, splitPack } = await import('../src/prompter.ts')
  const pack = '# Day 1 - Hook\nFirst words here.\n\n# Day 1 - Story\nSecond one.\n---\nNo title on this one.\n'
  assert.deepEqual(splitPack(pack), [
    { title: 'Day 1 - Hook', text: 'First words here.' },
    { title: 'Day 1 - Story', text: 'Second one.' },
    { title: 'Script 3', text: 'No title on this one.' },
  ])
  let d = importPack(defaultScripts(), pack)
  assert.equal(d.scripts.length, 4)
  d = importPack(d, '# Day 1 - Hook\nUpdated words.')
  assert.equal(d.scripts.length, 4)
  assert.equal(d.scripts.find((s) => s.title === 'Day 1 - Hook')!.text, 'Updated words.')
})

test('a dated pack keeps full titles', async () => {
  const { importPack } = await import('../src/prompter.ts')
  const d = importPack(defaultScripts(), '# Mon Dec 28 · Claude vs. ChatGPT vs. Grok: what each AI is best at\nWords.\n# Mon Dec 28 · My 2027 predictions\nMore words.')
  assert.equal(d.scripts[1].title, 'Mon Dec 28 · Claude vs. ChatGPT vs. Grok: what each AI is best at')
  assert.equal(d.scripts.length, 3)
})
