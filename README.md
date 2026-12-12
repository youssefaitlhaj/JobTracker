# JobTracker

A personal PWA for tracking job applications and knowing when to follow up.
Phone-first (installable on iPhone), syncs through Firebase, hosted on Vercel.

- **Today**: interviews coming up, follow-ups due, and "ghosted?" suggestions
- **Pipeline**: Saved → Applied → Screening → Interview → Offer, plus Rejected / Ghosted
- **Nudges**: 7 days after applying, 3 days after an interview, ghosted suggested after 21 days (editable)
- **Daily push** at 08:00 Paris time when something needs you
- Paste a job link to autofill, salary per hour / month / year, stats, CSV/JSON export
- Pipeline: board or list (sorted by what needs you) on desktop, stage tabs on phone
- Light and dark themes (automatic by default, switch in Settings)

## Stack

| Part | Where |
|---|---|
| UI | Vite + React + TypeScript, `src/` |
| Rules (nudges, stats) | `src/lib/domain.ts`, pure and unit-tested |
| Data | Firestore `users/{uid}` (settings, push tokens) and `users/{uid}/jobs/{id}`; offline cache on |
| Auth | Firebase Auth, Google |
| Link autofill | Vercel function `api/autofill.ts` |
| Daily push | Vercel Schedule `daily-nudge` → private function `api/nudge.ts` → Firebase Cloud Messaging |
| Offline + push display | `public/sw.js` |

## Develop

```bash
npm install
npm run dev        # http://localhost:5173 (Google sign-in uses a popup here)
                   # http://localhost:5173/?demo shows the app with sample data, no sign-in (dev only)
npm test           # rules + job-page parser
npm run build
```

`/api/*` only runs under `vercel dev` or on Vercel.

## One-time setup

The Firebase project `jobtracker-yah` already exists, with Firestore (eur3), security rules and Google sign-in.
The remaining steps need you in a console:

1. **Push key (VAPID).** Firebase console → Project settings → Cloud Messaging → Web Push certificates → *Generate key pair*.
   Put the public key in `.env` as `VITE_FIREBASE_VAPID_KEY` and commit it. It is public, like the rest of `.env`.
2. **Service account for the server functions.** Firebase console → Project settings → Service accounts → *Generate new private key*.
   In Vercel → Project → Settings → Environment Variables, add `FIREBASE_SERVICE_ACCOUNT`, paste the whole JSON as the value, and mark it Sensitive.
   Never commit this file.
3. **Vercel project.** Import the GitHub repo into Vercel. It detects Vite with no settings to change.
4. **Sign-in on your domain.** Production sign-in goes through `/__/auth` on your own domain (see `vercel.json`) so it works in the iPhone Home Screen app:
   - Firebase console → Authentication → Settings → Authorized domains → add your Vercel domain, e.g. `jobtracker-xyz.vercel.app`.
   - Google Cloud console → APIs & Services → Credentials → the *Web client (auto created by Google Service)* → Authorized redirect URIs → add `https://<your-domain>/__/auth/handler`.
5. **Reminder time.** `vercel.json` → `schedules.daily-nudge` runs at `0 8 * * *` in `Europe/Paris` (follows summer time). Change `schedule`/`timezone` there to move it.

Rules changes: `npx firebase-tools deploy --only firestore`.

## On iPhone

Open the site in Safari → Share → **Add to Home Screen** → open it from the Home Screen → turn on notifications.
iOS only allows web push for Home Screen apps (iOS 16.4+).
