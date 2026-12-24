# Pegrail

Live at https://closet-edit-7721.vercel.app

A digital wardrobe that lives in the browser. Photograph clothes or import them from a shop link, get outfits from a sentence, pack for trips, and see what the closet is missing.

## Run it

```bash
npm install
npm run dev            # local development, including the importer
npm run build          # type-check and build to dist/
npm run preview        # serve dist/ with the same headers Vercel sends
npm run test:coverage  # unit and integration tests, including the importer's
npm run test:e2e       # Chromium, desktop and mobile (first time: npx playwright install chromium)
```

Needs Node 24, the version Vercel will run it on. End-to-end tests run the real importer against an invented shop (`server/testing/fixtureShop.js`), so they never touch the network.

## Deploy

A static site plus one serverless function, `api/import.js`. There are no environment variables, API keys or outside services, and it fits the Hobby plan. Import the repo on Vercel; `vercel.json` covers the rest, including the security headers.

The function is plain JavaScript with checked JSDoc types, so it does not depend on Vercel's TypeScript build step. Only files in `api/` become routes; keep helpers in `server/` and tests out of `api/`.

## How it works

- **Storage.** Pieces, photos, saved looks and trips are kept in IndexedDB in the visitor's own browser. Photos and closet contents are never uploaded and nothing syncs between devices. Clearing site data erases it.
- **Import from a link.** Import sends only the product link to `/api/import`. The browser strips common tracking and session parameters first. The function reads JSON-LD, microdata and Open Graph tags, then redraws a product photo as a small JPEG. It does not store visitor submissions. `src/domain/suggest.ts` suggests editable values for review.
- **Unavailable stores.** The importer tries the live page first. If a complete listing is unavailable, an exact URL match in `server/catalog.json` can supply a dated public listing. The form identifies the snapshot and warns that prices can change. The catalog in this repo is empty, because listings and photos belong to the shops. To fill it, run `node scripts/refresh-catalog.mjs <public-product-url> ...` with the full list of public listings. Other blocked links stay in the form for manual completion.
- **Importer safety.** It only fetches https pages on the standard port at public addresses. `server/fetchPublic.js` checks every redirect, and the connection uses the same DNS answers that were checked. Page, photo, pixel, time and redirect limits apply, only same-origin JSON posts are accepted, and shop content is never passed through as is. Request limits are counted in each server instance's memory, so they slow abuse down rather than stop it. For a firm limit, add a Vercel Firewall rate-limit rule for `/api/import`.
- **Outfits.** Plain rules, not AI. `src/domain/brief.ts` reads the occasion, temperature, rain and requested pieces from the sentence. `scoring.ts`, `harmony.ts` and `stylist.ts` rank real combinations, and `explain.ts` writes reasons from the pieces chosen.
- **Weather.** There is no forecast lookup. The app uses the weather you type.
- **Photo cleanup.** `src/lib/pixels.ts` clears a plain backdrop by colour, starting from the edges. It works on plain walls and sheets, not busy rooms.
- **Sample closet.** 25 pieces in `src/domain/samples.ts` with images in `public/samples`. Visitors can remove them without touching their own pieces. To re-cut the images: `node scripts/split-samples.mjs <sheet.png>`.
