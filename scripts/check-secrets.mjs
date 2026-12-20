#!/usr/bin/env node
// Secret and personal-info checker.
//
// Looks for API keys, passwords, private keys and personal info (emails,
// phone numbers, ID or card numbers) and stops the commit or pull request
// if it finds any.
//
//   node scripts/check-secrets.mjs --staged   files about to be committed (git hook)
//   node scripts/check-secrets.mjs --all      every file tracked by git (CI, or by hand)
//
// False alarm? Add the words  secret-check: ignore  as a comment on that line.
// Need a new allowed email domain? Add it to ALLOWED_EMAILS below.

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const mode = process.argv.includes('--all') ? 'all' : 'staged'

// Files that should never be in git at all, whatever is inside them.
const FORBIDDEN_FILES = [
  { re: /(^|\/)\.env(\.(?!example$)[^/]+)?$/, why: 'a .env file (real settings belong only on your computer)' },
  { re: /\.(pem|key|p12|pfx|keystore|jks)$/i, why: 'a private key or certificate file' },
  { re: /(^|\/)id_(rsa|dsa|ecdsa|ed25519)$/, why: 'an SSH private key' },
  { re: /(^|\/)(credentials|service-account)[^/]*\.(json|ya?ml)$/i, why: 'a credentials file' },
]

// Text patterns that look like real secrets.
const SECRET_PATTERNS = [
  { re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/, why: 'private key' },
  { re: /\bAKIA[0-9A-Z]{16}\b/, why: 'AWS access key' },
  { re: /\b(gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})\b/, why: 'GitHub token' },
  { re: /\bsk-ant-[A-Za-z0-9_-]{20,}/, why: 'Anthropic API key' },
  { re: /\bsk-(proj-)?[A-Za-z0-9_-]{20,}/, why: 'OpenAI-style API key' },
  { re: /\bAIza[0-9A-Za-z_-]{35}\b/, why: 'Google API key' },
  { re: /\bxox[abprs]-[A-Za-z0-9-]{10,}/, why: 'Slack token' },
  { re: /\b[rs]k_live_[A-Za-z0-9]{16,}/, why: 'Stripe live key' },
  { re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, why: 'login token (JWT)' },
  {
    // e.g.  apiKey = <a long value>   or   PASSWORD: <a long value>
    re: /\b[\w-]*(api[_-]?key|secret|token|passw(or)?d|client[_-]?secret|access[_-]?key)\b\s*[:=]\s*['"`]?([A-Za-z0-9_\-+/=.]{12,})/i,
    why: 'a key or password written into a setting',
    // Allow obvious placeholders and code that reads the value from somewhere else.
    allow: /(your|example|placeholder|changeme|xxxx|dummy|import\.meta\.env|process\.env|<[^>]+>)/i,
  },
]

// Personal info (PII).
const ALLOWED_EMAILS = /@(example\.(com|org|net)|users\.noreply\.github\.com|noreply\.[\w.]+)$|^(noreply|no-reply)@/i
const PII_PATTERNS = [
  { re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, why: 'email address', isAllowed: (m) => ALLOWED_EMAILS.test(m) },
  { re: /(?<![\w.-])(\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}(?![\w.-])/g, why: 'phone number', isAllowed: (m) => /555[-.\s]?01\d\d/.test(m) },
  { re: /(?<![\w-])\d{3}-\d{2}-\d{4}(?![\w-])/g, why: 'Social Security number' },
  { re: /(?<!\d)(?:\d[ -]?){13,19}(?!\d)/g, why: 'card number', isAllowed: (m) => !luhn(m) },
]

// Files the PII/generic checks skip (machine-made, full of hashes).
const SKIP_CONTENT = [/(^|\/)package-lock\.json$/, /(^|\/)pnpm-lock\.yaml$/, /(^|\/)yarn\.lock$/]

function luhn(s) {
  const digits = s.replace(/\D/g, '')
  if (digits.length < 13 || /^(\d)\1+$/.test(digits)) return false
  let sum = 0
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i])
    if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9 }
    sum += d
  }
  return sum % 10 === 0
}

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
}

function listFiles() {
  const out = mode === 'all'
    ? git(['ls-files', '-z'])
    : git(['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'])
  return out.split('\0').filter(Boolean)
}

// --staged reads exactly what is about to be committed; --all reads files on disk.
function readText(path) {
  try {
    const buf = mode === 'all'
      ? readFileSync(path)
      : execFileSync('git', ['show', `:${path}`], { maxBuffer: 64 * 1024 * 1024 })
    return buf.includes(0) ? null : buf.toString('utf8') // null = binary file, skip
  } catch {
    return null // deleted or unreadable file
  }
}

const problems = []
for (const path of listFiles()) {
  for (const f of FORBIDDEN_FILES) {
    if (f.re.test(path)) problems.push(`${path}: this is ${f.why}. Remove it from git.`)
  }

  const text = readText(path)
  if (text == null || SKIP_CONTENT.some((re) => re.test(path))) continue

  const isEnvExample = /(^|\/)\.env\.example$/.test(path)
  text.split('\n').forEach((line, i) => {
    if (/secret-check:\s*ignore/i.test(line)) return
    const where = `${path}:${i + 1}`

    if (isEnvExample) {
      const m = line.match(/^\s*([A-Z0-9_]*(KEY|SECRET|TOKEN|PASSWORD)[A-Z0-9_]*)\s*=\s*(\S+)/)
      if (m) problems.push(`${where}: ${m[1]} has a value. .env.example must only have blank placeholders.`)
    }

    for (const p of SECRET_PATTERNS) {
      const m = line.match(p.re)
      if (m && !(p.allow && p.allow.test(line))) problems.push(`${where}: looks like ${p.why}.`)
    }
    for (const p of PII_PATTERNS) {
      for (const m of line.matchAll(p.re)) {
        if (!(p.isAllowed && p.isAllowed(m[0]))) problems.push(`${where}: looks like a personal ${p.why}.`)
      }
    }
  })
}

if (problems.length) {
  console.error('\n🚫 Stopped: possible secrets or personal info found.\n')
  for (const p of problems) console.error('  - ' + p)
  console.error('\nRemove them (keep real keys in your .env file, which git ignores).')
  console.error('If one is a false alarm, add the comment "secret-check: ignore" on that line.\n')
  process.exit(1)
}
console.log(`✅ Secret check passed (${mode === 'all' ? 'all tracked files' : 'staged files'}).`)
