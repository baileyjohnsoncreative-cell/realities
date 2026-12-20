# Realities

Apps for **Even Realities G2** smart glasses (and the **R1 ring**), built with the
official [Even Hub SDK](https://hub.evenrealities.com/docs/get-started/overview).

> This repo will be public one day, so it is set up to **never** upload API keys,
> passwords or personal info. See [Keeping secrets safe](#keeping-secrets-safe).

## What's inside

| Folder / file | What it is |
|---|---|
| `apps/hello-g2/` | Your first app. Shows a message on the glasses, counts taps, and tells you if the tap came from the glasses or the R1 ring. Double-tap closes it. |
| `apps/hello-g2/src/main.ts` | The app's code. This is the file you'll change most. |
| `apps/hello-g2/app.json` | The app's "ID card" for Even Hub (name, version, permissions). |
| `.env.example` | A blank template for your private settings. |
| `scripts/check-secrets.mjs` | The safety checker that blocks keys and personal info. |

## First-time setup (once per computer)

You need Node.js 20.17 or newer (you already have it).

Open Terminal and run:

```bash
git clone https://github.com/baileyjohnsoncreative-cell/realities.git
cd realities
npm install
```

`npm install` downloads the Even Hub SDK, the glasses simulator and the Even Hub
command-line tool, and switches on the safety check that runs before every commit.

## Run the app

1. Start the app (leave this Terminal window open):
   ```bash
   npm run dev
   ```
2. **See it on a pretend pair of glasses** on your computer. In a second Terminal window:
   ```bash
   npm run simulate
   ```
3. **See it on your real G2 glasses.** Make sure your phone and computer are on the same
   Wi-Fi, then in a second Terminal window:
   ```bash
   npm run qr
   ```
   Scan the QR code with the Even app on your phone (developer mode).

Tap the glasses arm or the R1 ring and the tap counter goes up.

## Publish to Even Hub (later)

```bash
npx evenhub login     # sign in to your Even Hub developer account (asks for your password in Terminal)
npm run pack          # makes apps/hello-g2/hello-g2.ehpk
```

Then upload it with `npx evenhub create` (first time) or `npx evenhub upload`, or in the
[developer portal](https://evenhub.evenrealities.com). Your Even Hub login is saved
in your home folder (`~/.config/evenhub`), **outside** this repo, so it's never uploaded.

Before publishing, change `package_id` in `apps/hello-g2/app.json` to your own unique ID.

## Make another app

Copy one of the official templates into `apps/`:

```bash
npx degit even-realities/evenhub-templates/minimal apps/my-new-app
```

Other templates: `text-heavy` (reading), `asr` (voice), `image` (pictures).
Then run `npm install` again from the main folder.

## Keeping secrets safe

- **Real keys go in `.env`**, never in code. Make it with `cp .env.example .env`.
  Git ignores `.env`, so it stays on your computer.
- **`VITE_` settings are not secret.** Anything named `VITE_...` gets built into the app,
  and anyone who installs it can read it. Secret keys (OpenAI, Google, etc.) need a small
  server in between. Ask Claude when you get there.
- **Before every commit**, a check runs automatically and stops the commit if it sees a key,
  password, email address, phone number or card number.
- **On every pull request**, GitHub runs the same check plus
  [gitleaks](https://github.com/gitleaks/gitleaks), which knows hundreds of key formats.
- **Check everything by hand** any time: `npm run check:secrets`
- False alarm? Add the comment `secret-check: ignore` to that line.

**If a key ever gets uploaded by mistake:** deleting the file isn't enough, because git keeps
history. Cancel the key on the provider's website and make a new one first, then ask Claude
to help clean the history.

## Useful links

- [Even Hub developer docs](https://hub.evenrealities.com/docs/get-started/overview)
- [Display rules (576 x 288 pixel screen)](https://hub.evenrealities.com/docs/build/display)
- [Official templates](https://github.com/even-realities/evenhub-templates)
- [SDK on npm](https://www.npmjs.com/package/@evenrealities/even_hub_sdk)
