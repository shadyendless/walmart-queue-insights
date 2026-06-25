# Walmart Queue Insights

A simple Chrome (Manifest V3) extension that watches Walmart's `validateTickets`
network call and shows a floating panel with the products you're queued for,
your ticket number, an estimated turn time, and Walmart's likelihood hint.

> ⚠️ The "Likely/Unlikely" badge is Walmart's own coarse `admissionLikelihood`
> value, and the turn time is their estimate. Both are **not deterministic** and
> are **in no way a guarantee** of what you can buy or when. Values change on
> every refresh.

## How it works

1. `interceptor.js` runs in the page's **MAIN world** at `document_start` and
   patches `fetch` + `XMLHttpRequest`. When it sees a response from
   `…/validateTickets`, it forwards the parsed JSON via `window.postMessage`.
2. `content.js` runs in the isolated content-script world, listens for that
   message, and renders/updates the overlay (`overlay.css`).

This split is necessary because content scripts cannot read network response
bodies directly — the main-world hook can.

## Install it

### 1. Download the extension

**Option A — Download the ZIP (no tools needed)**

1. Go to <https://github.com/shadyendless/walmart-queue-insights>.
2. Click the green **Code** button → **Download ZIP**.
3. Unzip it somewhere you'll keep it (the folder must stay put — Chrome loads it
   from this location every time).

**Option B — Clone with Git**

```bash
git clone https://github.com/shadyendless/walmart-queue-insights.git
```

### 2. Load it into Chrome

1. Open `chrome://extensions` in Chrome (or any Chromium browser — Edge, Brave,
   Arc, etc.).
2. Toggle **Developer mode** on (top-right corner).
3. Click **Load unpacked** and select the `walmart-queue-insights` folder you
   downloaded or cloned.
4. The extension is now installed. To update later, pull/redownload the files
   and click the **↻ reload** icon on the extension's card.

### 3. Use it

Visit walmart.com and join a queue — the panel appears bottom-right when the
`validateTickets` call fires. **Drag the header** to move it out from behind the
queue sidebar (its position is remembered), and click the **–/+** button to
minimize/expand.

## Data fields used

| Shown            | Source field                              |
| ---------------- | ----------------------------------------- |
| Product name     | `customMetadata.item.name`                |
| Image / price    | `customMetadata.item.imageURL` / `.currentPrice` |
| Chance badge     | `customMetadata.admissionLikelihood`      |
| Ticket number    | `ticket`                                  |
| Est. turn time   | `expectedTurnTimeUnixTimestamp`           |
