# Realities

Apps for **Even Realities G2** smart glasses (and the **R1 ring**), built with the
official [Even Hub SDK](https://hub.evenrealities.com/docs/get-started/overview).

> This repo will be public one day, so it is set up to **never** upload API keys,
> passwords or personal info. See [Keeping secrets safe](#keeping-secrets-safe).

## What's inside

| Folder / file | What it is |
|---|---|
| `apps/dashboard/` | **Your daily dashboard.** Tabs so far: [Habit tracker](#habit-tracker), [Teleprompter](#teleprompter) and [Weekly reminders](#weekly-reminders). More tabs come later. |
| `apps/hello-g2/` | Your first app. Shows a message on the glasses, counts taps, and tells you if the tap came from the glasses or the R1 ring. Double-tap closes it. |
| `apps/dashboard/src/` | The dashboard's code. `habits.ts`, `prompter.ts` and `reminders.ts` have the rules, `tabs/` draws each glasses tab, `phone/` draws the phone screen, `shell.ts` switches tabs. |
| `apps/dashboard/app.json` | The app's "ID card" for Even Hub (name, version, permissions). |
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

`npm run dev` starts the dashboard. To run the old Hello G2 app instead, use `npm run dev:hello`.

## Switching tabs

On the glasses: **tap, then press and hold** to open the glasses menu, swipe to a tab, tap to pick it.
On the phone: tap a tab at the top. The glasses follow the phone, and the phone follows the glasses.
Double-tap closes the app from any tab.

## Habit tracker

**On the glasses** (glasses arm or R1 ring):

| Do this | What happens |
|---|---|
| Swipe up / down | Move the ▶ cursor |
| Tap on **Water** | +1 glass |
| Tap on a habit | Tick it off (tap again to untick) |
| Press and hold on **Water** | Take one glass away (for mis-taps) |
| Double-tap | Close the app |

**On your phone** (the app's page inside the Even app): see your streak, best streak,
points and level, tick things off, and edit your habit stack (add, rename, reorder,
remove) and your daily water goal.

**How the game works:**
- Your "stack" is your habits in the order you do them. Water is always on top.
- A day is **complete** when every habit is ticked and you hit your water goal.
- **Streak** = complete days in a row. Today joins the streak once it's complete,
  and an unfinished today doesn't break yesterday's streak.
- **Points:** 5 per glass (up to your goal), 10 per habit, +25 for a complete day.
  Every 100 points is a new level.

Your data is saved on your phone only. It is never uploaded anywhere.

## Teleprompter

Add scripts on your phone (Teleprompter tab, **+ New script**, paste, Save), or paste many
at once with **Import a pack**: start each script with a line like `# Mon Dec 28 · Title`.
Pasting an updated pack again replaces scripts with the same title. Scripts stay on your
phone; don't commit them to this repo while it's public. If titles have dates, the glasses
list starts on today's first script. Tap **Play**
to show one on the glasses, or open it from the list on the glasses.

While a script is open, the glasses mic listens for **when** you're talking (it doesn't
turn your words into text). The script moves up while you talk and waits when you stop.
Other people talking near you shouldn't move it. Set your speaking speed on the phone.

| Do this | What happens |
|---|---|
| Tap | Pause / start listening again |
| Swipe down / up | Skip ahead / go back one line |
| Press and hold | Back to your list of scripts |

The mic is off while paused or on another tab. Sound is never recorded or uploaded.
Loading scripts from a Google Drive folder by voice comes in a later step.

## Weekly reminders

Your week starts on your **planning day** (Sunday to start; change it on the phone). That
day the glasses remind you to plan. On the phone, add each reminder for a day or "any day".

On the glasses the list shows late and today's reminders first, then later days, then
"any day", with finished ones at the bottom. Swipe to move, tap to tick one off.

When a new week starts, finished reminders are cleared and unfinished ones carry over,
marked **late**. Give one a new day on the phone to plan it again.

The glasses can't pop up an alert while the app is closed (Even apps can't run in the
background), so you see reminders when you open the dashboard.

To change the starter habits or the points rules, edit `apps/dashboard/src/habits.ts`.
Run the checks with `npm test`.

## Publish to Even Hub (later)

```bash
npx evenhub login     # sign in to your Even Hub developer account (asks for your password in Terminal)
npm run pack          # makes apps/dashboard/dashboard.ehpk
```

Then upload it with `npx evenhub create` (first time) or `npx evenhub upload`, or in the
[developer portal](https://evenhub.evenrealities.com). Your Even Hub login is saved
in your home folder (`~/.config/evenhub`), **outside** this repo, so it's never uploaded.

Before publishing, change `package_id` in `apps/dashboard/app.json` to your own unique ID.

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
