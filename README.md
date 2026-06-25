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

## Load it

1. Open `chrome://extensions`.
2. Toggle **Developer mode** (top right).
3. Click **Load unpacked** and select this folder.
4. Visit walmart.com and join a queue — the panel appears bottom-right when the
   `validateTickets` call fires. **Drag the header** to move it out from behind
   the queue sidebar (its position is remembered), and click the **–/+** button
   to minimize/expand.

## Data fields used

| Shown            | Source field                              |
| ---------------- | ----------------------------------------- |
| Product name     | `customMetadata.item.name`                |
| Image / price    | `customMetadata.item.imageURL` / `.currentPrice` |
| Chance badge     | `customMetadata.admissionLikelihood`      |
| Ticket number    | `ticket`                                  |
| Est. turn time   | `expectedTurnTimeUnixTimestamp`           |
