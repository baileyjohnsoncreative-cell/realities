// Teleprompter logic: no glasses code here, so it can be tested on a computer.
//
// How "scrolls while you talk" works without speech-to-text:
//   1. The glasses mic sends us sound in small chunks.
//   2. VoiceDetector checks how loud each chunk is compared with the room's
//      background noise. Loud enough = you're talking.
//   3. While you're talking, the script moves forward at your speaking speed
//      (words per minute, set on the phone). When you stop, it stops.

// ---- Scripts ----

export interface Script {
  id: string
  title: string
  text: string
}

export interface ScriptData {
  version: 1
  scripts: Script[]
  wpm: number // speaking speed, words per minute
}

export const MAX_SCRIPTS = 60
export const MAX_TITLE = 100
export const MAX_SCRIPT_CHARS = 20000

export function defaultScripts(): ScriptData {
  return {
    version: 1,
    wpm: 140, // GUESS: a relaxed speaking pace. Change it on the phone.
    scripts: [
      {
        id: 'sample',
        title: 'Practice script',
        text:
          'This is a practice script. Start talking and the words move up with you. ' +
          'Stop talking and they wait for you. Tap to pause or start again. ' +
          'Swipe down to skip ahead a line, or swipe up to go back. ' +
          'Press and hold to go back to your list of scripts. ' +
          'Add your own scripts on your phone, in the Teleprompter tab.',
      },
    ],
  }
}

export function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length
}

// Rough reading time like "2 min" for the phone list.
export function readingTime(text: string, wpm: number): string {
  const minutes = wordCount(text) / Math.max(1, wpm)
  return minutes < 1 ? 'under 1 min' : `${Math.round(minutes)} min`
}

export function setWpm(data: ScriptData, wpm: number): ScriptData {
  if (!Number.isFinite(wpm)) return data
  return { ...data, wpm: Math.max(60, Math.min(250, Math.round(wpm))) }
}

function cleanTitle(title: string): string {
  return title.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE)
}

export function addScript(data: ScriptData, title: string, text: string): ScriptData {
  if (data.scripts.length >= MAX_SCRIPTS || !text.trim()) return data
  const id = `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  const script = { id, title: cleanTitle(title) || 'Untitled script', text: text.slice(0, MAX_SCRIPT_CHARS) }
  return { ...data, scripts: [...data.scripts, script] }
}

export function updateScript(data: ScriptData, id: string, title: string, text: string): ScriptData {
  return {
    ...data,
    scripts: data.scripts.map((s) =>
      s.id === id ? { ...s, title: cleanTitle(title) || s.title, text: text.slice(0, MAX_SCRIPT_CHARS) } : s,
    ),
  }
}

// Splits a pasted "script pack" into separate scripts.
// Each script starts with a title line beginning with "#" (like "# Dec 28 - Morning"),
// and/or scripts are separated by a line of three dashes "---".
export function splitPack(text: string): { title: string; text: string }[] {
  const out: { title: string; text: string }[] = []
  let title = ''
  let body: string[] = []
  const flush = () => {
    const words = body.join('\n').trim()
    if (words) out.push({ title: title || `Script ${out.length + 1}`, text: words })
    title = ''
    body = []
  }
  for (const line of text.replace(/\r/g, '').split('\n')) {
    if (/^\s*-{3,}\s*$/.test(line)) {
      flush()
    } else if (/^\s*#+\s+\S/.test(line)) {
      flush()
      title = line.replace(/^\s*#+\s*/, '').trim()
    } else {
      body.push(line)
    }
  }
  flush()
  return out
}

// Adds every script from a pack. A script whose title already exists is replaced,
// so pasting an updated pack again doesn't make doubles.
export function importPack(data: ScriptData, text: string): ScriptData {
  let next = data
  for (const item of splitPack(text)) {
    const existing = next.scripts.find((s) => s.title === cleanTitle(item.title))
    next = existing ? updateScript(next, existing.id, item.title, item.text) : addScript(next, item.title, item.text)
  }
  return next
}

export function removeScript(data: ScriptData, id: string): ScriptData {
  return { ...data, scripts: data.scripts.filter((s) => s.id !== id) }
}

export function parseScripts(text: string | null | undefined): ScriptData {
  const fallback = defaultScripts()
  if (!text) return fallback
  try {
    const raw = JSON.parse(text)
    if (!raw || !Array.isArray(raw.scripts)) return fallback
    const scripts: Script[] = raw.scripts
      .filter((s: any) => s && typeof s.id === 'string' && typeof s.text === 'string')
      .map((s: any) => ({
        id: s.id,
        title: cleanTitle(String(s.title ?? '')) || 'Untitled script',
        text: s.text.slice(0, MAX_SCRIPT_CHARS),
      }))
      .slice(0, MAX_SCRIPTS)
    return setWpm({ version: 1, scripts, wpm: fallback.wpm }, Number(raw.wpm ?? fallback.wpm))
  } catch {
    return fallback
  }
}

export function serializeScripts(data: ScriptData): string {
  return JSON.stringify(data)
}

// ---- Breaking a script into lines that fit the glasses ----

export interface Line {
  text: string
  firstWord: number // index of this line's first word in the whole script
  words: number
}

// Greedy word wrap. `measure` gives a string's width in pixels on the glasses.
export function wrapScript(text: string, maxWidth: number, measure: (s: string) => number): Line[] {
  const lines: Line[] = []
  let wordIndex = 0
  for (const paragraph of text.split(/\n+/)) {
    const words = paragraph.split(/\s+/).filter(Boolean)
    let current: string[] = []
    const flush = () => {
      if (!current.length) return
      lines.push({ text: current.join(' '), firstWord: wordIndex, words: current.length })
      wordIndex += current.length
      current = []
    }
    for (const word of words) {
      const candidate = current.length ? `${current.join(' ')} ${word}` : word
      if (current.length && measure(candidate) > maxWidth) flush()
      current.push(word)
    }
    flush()
  }
  return lines
}

// Which line holds a given word position.
export function lineAt(lines: Line[], wordPos: number): number {
  for (let i = lines.length - 1; i >= 0; i--) {
    if (wordPos >= lines[i].firstWord) return i
  }
  return 0
}

// ---- Telling when you're talking ----

// Loudness of one chunk of 16-bit sound (bigger = louder).
export function loudness(pcm: Uint8Array): number {
  const samples = Math.floor(pcm.length / 2)
  if (!samples) return 0
  const view = new DataView(pcm.buffer, pcm.byteOffset, samples * 2)
  let sum = 0
  for (let i = 0; i < samples; i++) {
    const s = view.getInt16(i * 2, true)
    sum += s * s
  }
  return Math.sqrt(sum / samples)
}

// GUESS: these numbers are a starting point; tune them on the real glasses.
export const VOICE = {
  minLoudness: 400, // anything quieter is never talking
  aboveNoise: 2.5, // talking = this many times louder than the room
  holdMs: 600, // keep "talking" this long after you go quiet (gaps between words)
}

export class VoiceDetector {
  private noise = VOICE.minLoudness / VOICE.aboveNoise
  private lastVoiceAt = -Infinity

  // Returns true while you're talking.
  feed(level: number, nowMs: number): boolean {
    const threshold = Math.max(VOICE.minLoudness, this.noise * VOICE.aboveNoise)
    if (level > threshold) {
      this.lastVoiceAt = nowMs
      // A steady loud sound (a fan, traffic) slowly becomes "the room" so it stops counting.
      // Real talking has short quiet gaps between words, which pull this back down.
      this.noise = this.noise * 0.9995 + level * 0.0005
    } else {
      this.noise = this.noise * 0.95 + level * 0.05 // learn the room's quiet level
    }
    return nowMs - this.lastVoiceAt <= VOICE.holdMs
  }
}

// How many words to move forward after `ms` milliseconds of talking.
export function wordsFor(ms: number, wpm: number): number {
  return (Math.max(0, ms) / 60000) * wpm
}
