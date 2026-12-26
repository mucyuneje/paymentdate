# PaymentDate

A mobile-first payment calendar for projects covering **January 2026 – January 2028** (one month shown at a time).

- **Projects** — create multiple projects/clients, switch between them with the chips at the top, and edit them with the **Edit** button. Each project has its own rates, deduction, auto-cross start date, disabled days, and payments.
- **Changing daily rates** — in **Edit project** → **Rate changes**, add the first date a new rate applies (e.g. 7,000/day until Oct 6, then 5,000/day from Oct 7). Each worked day uses the rate active on that day.
- **Worked days** — days from the project's auto-cross start up to today cross off automatically. Tap any date to manually mark or unmark it.
- **Disabled days** — tap **Disable dates**, then tap a date to disable it and give a reason (holiday, sick day, no work…). Disabled days are removed from earnings and can be re-enabled any time.
- **Payments & balance** — record money received (amount, date, note) in **Payments**. The plain formula: **Still owed = total earned − paid**. Total earned = sum of each worked day × its daily rate, minus the optional one-time deduction.

![legend] Worked = coral crossed day, Disabled = grey crossed day, Today = outlined.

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

## Settings

Open `script.js` to change defaults:

- `DEFAULT_RATE` — default amount added per worked day (currently `5000`)
- `MIN_YEAR` / `MAX_YEAR` — calendar range (currently `2026` to `2028`)

All data (projects, marks, disabled days, payments) is stored locally in this browser via `localStorage` under `paymentdate-v2`. Existing data from the previous version is migrated automatically on first load. The service worker uses a network-first cache, so deployed updates show up as soon as the device is online.
