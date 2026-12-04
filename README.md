# The Lakes Gardener app

**Read `CLAUDE.md` first.** The live branch is `gh-pages`. Never push to `main`. Netlify is no longer used; the notes about it below are history.

Schedule, visits, invoices and customers for The Lakes Gardener.

- Screens: this folder, hosted on GitHub Pages. Every push to `gh-pages` goes live.
- Data and logins: Supabase project `lakes-gardener` (London). Row-level security keeps each login's records private.
- Emails: `supabase/functions/send-document` sends invoice and receipt PDFs through Resend.

No customer data or secret keys belong in this repository.

## Hosting status (15 Oct 2026)

- Live app: https://thelakesgardener.github.io/lakes-gardener-app/ (GitHub Pages, serves the `gh-pages` branch).
- The old Netlify site (lakes-gardener-app) is still linked to `main` and is frozen at commit 4a4ed64. It sits in someone else's Netlify team and its free credits are used up, so **push app updates to `gh-pages` only** until that Netlify site is deleted.
- Still to do:
  1. Supabase → Authentication → URL Configuration: set Site URL to the GitHub Pages address and add it under Redirect URLs, so email login links open the new address.
  2. Netlify (the other team's login): delete the lakes-gardener-app site. Leave the other site in that team alone.
  3. Save the new address to the phone's home screen and log in once.

## Tools hub (added 27 Nov 2026)

- Front door for all tools: https://thelakesgardener.github.io/lakes-gardener-app/hub/ (Users, Tools, Upgrades, On the list). One sign-in shared by every tool.
- Android app "Lakes Tools" (opens the hub with Site Pack, Garden, Map Quote inside): https://thelakesgardener.github.io/lakes-gardener-app/hub/LakesTools.apk
- Garden plants & care: https://thelakesgardener.github.io/lakes-gardener-app/garden/ – photo plant ID (server function `plant-id`, needs Supabase secret `PLANTNET_API_KEY`), plants saved per client garden (table `garden_plants`), UK care calendar (`garden/care.js`, our own rules).
- Site Pack sync: tables `sp_sheets`, `sp_revisions`, `sp_items`, private storage bucket `site-pack`; shared with the owner's team through `sp_owner()`.

## Site Pack and Map Quote (added 27 Nov 2026)

- Site Pack (drawings on site): https://thelakesgardener.github.io/lakes-gardener-app/site-pack/
  - Opens DWG, DXF, PDF and photos of plans; layers, snapping, real-scale measuring, pins with photos and replies, revisions, red pen, CAD line/text/revision-cloud edits, DXF export at true coordinates.
  - Works offline once opened (installs to the home screen). Drawings are stored in our own format on the device after the first open.
  - Android test app: https://thelakesgardener.github.io/lakes-gardener-app/site-pack/SitePack.apk (source in `site-pack-android/`).
  - Third-party parts are listed in `site-pack/lib/THIRD-PARTY.txt` (LibreDWG is GPL-3.0; pdf.js is Apache-2.0).
- Map Quote (satellite measuring and quotes): https://thelakesgardener.github.io/lakes-gardener-app/map-quote/
- Both are separate folders; the main app is unchanged.
