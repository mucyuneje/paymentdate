# PaymentDate

A small payment calendar for **October–December 2026**. Dates cross off automatically from **October 15**, and each crossed day adds **5,000**. You can tap any date to manually cross or uncross it (including before October 15 and past/auto-crossed dates).

## Run it

Open `index.html` directly, or start the included local server:

```powershell
node serve.mjs
```

Then open `http://localhost:8080`.

## Use it as a mobile app

This version is an installable **PWA** (Progressive Web App). It has an app icon, works offline once cached, and opens without the browser interface when installed.

1. Put the `paymentdate` folder on any static HTTPS host, such as GitHub Pages, Netlify, or Vercel.
2. Open the hosted URL on your phone.
3. On Android/Chrome, tap **Install app** (or use the browser menu and choose **Install app**).
4. On iPhone/Safari, tap **Share** → **Add to Home Screen**.
5. Open **PaymentDate** from your home screen.

Installing from a hosted HTTPS address is required for the full app experience. Opening the local file directly still works, but the installable/offline app features are disabled.

## Settings

Open `script.js` to change:

- `DAILY_RATE` — amount added per crossed day (currently `5000`)
- `AUTO_START_KEY` — first date that crosses automatically (currently `"2026-10-15"`)
- `MONTHS` — the months shown on the calendar

Manual marks/overrides are stored locally on the device. Automatic dates are calculated from the current date, so no server is needed.
