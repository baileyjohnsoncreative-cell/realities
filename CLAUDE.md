# Notes for Claude

- Owner is a beginner coder: explain simply, ask before big changes.
- Apps for Even Realities G2 glasses + R1 ring, one per folder in `apps/` (npm workspaces).
  SDK: `@evenrealities/even_hub_sdk`. Docs: https://hub.evenrealities.com/docs
- This repo will become PUBLIC. Never commit API keys, tokens, passwords or personal info
  (names, emails, phone numbers, addresses, photos, audio). Real values go in `.env` (gitignored).
  Never ask the owner to paste a key into chat.
- Never put a secret in a `VITE_` variable: Vite builds those into the shipped app.
- Run `npm run check:secrets` before committing. Don't weaken `scripts/check-secrets.mjs`,
  `.gitignore` or `.github/workflows/secret-scan.yml` without asking.
- Single tap (`CLICK_EVENT` = 0) arrives with `eventType` undefined; see `apps/hello-g2/src/main.ts`.
