# The Lakes Gardener App — Project Notes for Claude

## ⚠️ Git branches — read first

* The LIVE branch is `gh-pages`. Every push to `gh-pages` goes live at https://thelakesgardener.github.io/lakes-gardener-app/
* `gh-pages` is the default branch on GitHub (set by Alan, Dec 2026). NEVER push to `main`: it is old and out of date. (The old Netlify link has been disconnected.)
* Work on `gh-pages`, and ask Alan before pushing, because a push changes the live app.

## About me

* I'm Alan, a gardener, designer and landscaper in Windermere, UK (business: The Lakes Gardener, ~7 years).
* I'm new to coding. Explain things in plain English, step by step, and tell me exactly what to click.
* I'm watching my credits: keep answers short, don't re-read the whole project unless needed, one task at a time.

## What this app is

* My own Jobber replacement: customers, visits, time per job, materials, invoices and receipts.
* Goal: live and sellable by January 2027 as a monthly subscription for UK gardeners and landscapers.
* Must stay cheap/free to run and easy to use on a phone on site.

## Tech setup

* Front end: web app (to be wrapped for the App Store and Google Play with Capacitor later).
* Hosting: GitHub Pages, served from the `gh-pages` branch (moved off Netlify so Claude Code can work on it). Check this if anything looks different.
* Database: Supabase. Checked 3 Dec 2026: the main app and all the tools use the "The Lakes Gardener" Supabase org (project lakes-gardener, London). Alan is an Owner of the org; Collette's account is still in it for now (see BLOCKER). Still check before changing any data.
* Sign-in: one login for everything. Tools don't have their own sign-in form; if signed out, they send you to the main app, which brings you back. The old Lakes Tools phone app (hub/LakesTools.apk) has its own separate login. For now, use the Chrome version added to the home screen. A proper fix comes with the app store version.
* Email: Resend, sending invoices/receipts from thelakesgardener.co.uk.
* NEVER touch Collette's Tooth Fairy 2 U app, her Supabase org or her Netlify sites.

## Users and permissions

* Owner: sees everything, including costs and customer settings.
* Gardener/team member: enters time spent per job only. Can't see visit cost totals or change customer settings.

## Core features (how they should work)

* "Mark as done" on the first visit screen (most visits run to schedule).
* One combined edit system for visits.
* Extra visits ("parts") on a job, each with its own task and line items.
* Hours x rate always visible to catch errors.
* One-tap invoice and receipt emails.

## Tools and features

* Quote-from-the-map: trace a lawn on satellite imagery for an estimate, adjusted after the first-visit survey (built standalone).
* UK plant library: name, height, spread, variegated, colour, evergreen/deciduous, flowering season only. RHS hardiness ratings (US zones converted, both shown with a caveat if marginal). Non-UK-hardy plants hidden as "exotics". Only plants available in the UK. Sources: my Vectorworks Landmark list + Proven Winners.
* Plant ID + a care plan for each plant in each client's garden.
* Garden measuring with phone GPS and mapping (no Moasure).
* Site Pack (drawings): store all drawings, surveys and revisions per job. Our own DWG/DXF/PDF viewer and editor. Native DWG is a must (no conversion), and it must work offline on site.
* Enquiry auto-reply: answers area questions ("do you cover Bowness?"), gives rough prices, takes quote requests by website chat or email.

## Survey workspace rules

Vision: the only toolbox a consultant designer, landscaper or gardener needs when going to a site blind.

* Plant ID is available across all areas of the app.
* A survey can be done on the map, or on a DWG/DXF/PDF drawing (editable, or as an overlay).
* Workflow: pin a plant → choose size/spread from a drop-down → mark it **Existing / Renovate / Remove**. Each choice carries a cost that feeds the quote and the schedule of works, broken down by stage.
  * **Remove** = costed, and taken off the design drawings.
  * **Renovate** = costed; its symbol shrinks by the agreed % and it stays on the drawings.
  * **Existing** = stays on all drawings, with a minimal label on the plan.

### Pricing and survey: how it's built (Dec 2026)

* `pricing/` = owner-only pricing page. `survey/` = site survey (map or Site Pack drawing), quote and schedule of works. `pricing/calc.js` = all the sums.
* The rate card (103 items, Landscape Library 2026) lives ONLY in the Supabase table `rate_card`. This repo is public: never put the rates or specification wording in it.
* Base rates are never edited. `price_list()` works out final prices in the database: base → April increase → owner markup → zone %. Only the owner can read base rates, markup and zones (`company_pricing`, `price_zones`).
* Gardeners and staff do NOT see prices in surveys (Alan, Dec 2026). The owner can switch them on for staff on the pricing page (`staff_see_prices`, off by default). Even then staff only get final prices. The database enforces this.
* All rates are stored ex VAT. Issued quotes (`issued_quotes`) can't be changed or deleted.
* Agreed with Alan: renovated plants' symbols shrink by 30% by default. The floating bench (item 22) stays priced per metre run for now.
* Survey opens on the Survey plan (every plant at true scale). The Design plan hides Remove plants and shrinks Renovate ones.
* + Work goes: shape → work type → item → price. Work types are grouped in `pricing/calc.js` (`WORK`).
* Work that isn't on the rate card = the owner's own items (table `custom_items`, edited on the pricing page). Their price is used as typed plus the zone %, with no markup or April increase. Pressure washing is the first; Alan fills in its price.
* Plant library: private Supabase table `plant_library` (9,729 plants: names, spread, tree or not), read by `plants/search.js` for signed-in owners and their teams only. Moved out of the public repo Dec 2026 because the Vectorworks licence is unclear. Never put it back in the repo. Rebuilt from Alan's Vectorworks 2026 data because the earlier 11,348-plant file could not be found.
* Site levels (Dec 2026): `survey/levels.js` reads Environment Agency LiDAR heights, saved on the phone for offline use and in the private Supabase bucket `lidar` (edge function `lidar`, stops at 800 MB). Always label them "Approximate – EA LiDAR, confirm on site" and credit "© Environment Agency".
* Each survey has a finished floor level = 0.00 (`ffl`): Estimated, Steps, Client measured, From drawings, Measured, Laser-calibrated or Topo. The first three put "Levels to be confirmed on site" on quotes.
* Decks: planning warning over 300 mm, guarding over 600 mm (both editable on the pricing page; no 450 mm company trigger). Guarding adds the handrail item (rate card 19) for edges that aren't against a wall.
* `survey/step.html` = the client's "how high is your door step?" page (table `step_requests`, no client details in the link). `survey/buildings/` = OS OpenMap Local outlines for the Lakes.
* The EA allows only about 20 height requests a minute. The 15 km around Windermere (42 tiles) is preloaded by the `lidar-preload` job, which removes itself when finished.
* Topo sheet (Dec 2026): `survey/topo.js` builds an indicative survey drawing from LiDAR and OS open data (`survey/roads/`, `survey/buildings/`). It is saved into Site Pack's own storage as `topo-sheet.dxf`, so Site Pack's code is unchanged. Its edges must match what `dwgview.js` works out, or positions shift on other devices.
* Topo sheets are a premium feature: table `company_plan` (`topo_sheets`), one-site price on the pricing page. No payments yet.
* Desktop mode (Dec 2026) is the same survey page, not a second app. Under 768px = phone field mode, 768px and over = design tools, 1200px and over = layers, items, costing and schedule all visible. Never make a separate desktop version.
* A second quote on a survey is the final quote: `CALC.compare()` shows what changed since the last issued one before it can be issued. Drawings are drawn in pieces (`drawingLayer`), only what's on screen.
* Road edges on topo sheets are guessed from the road's number or name (`ROAD` in `survey/topo.js`), because OS open data only has centre lines. Widths can be edited on the sheet.
* Surfaces (`kind:'surface'`) are traced areas with a material. They're never priced themselves: "Price work on this" makes a work item that follows the surface's shape. Suggested surfaces (`guess`) are never priced or exported until confirmed.
* Trees 4 m+ never get an automatic price (`isTree` in `survey/survey.js`): the owner types the tree surgery price, and renovate is 60% of it.
* Trees found from LiDAR (`auto`) are suggestions only until confirmed. "Not there" positions are kept in `gone` on the survey. `survey/flown.json` = the year LiDAR was flown.
* Maintenance = own items with work type `Maintenance`, priced per visit and kept out of the one-off total. Accepted quotes add unpriced visits to `schedule_items` (ids start `mq_`), so the customer's own price (Monthly contract) is what's charged.
* "Save Kendal for offline" (`AREA` in `survey/survey.js`) keeps an area's heights and outlines on the phone. The `survey-data` cache must survive service worker updates.
* `signInLock` (`pricing/calc.js`): sign-in must never wait forever on another open page. Use it in any new `createClient` (every page has it; the main app, Site Pack, Garden and tools page carry their own small copy).
* Phones (under 768px): the survey panel is a bottom sheet (`sheet()` in `survey/survey.js`: 0 tabs only, 1 half, 2 full). `startDraw` collapses it and `stopDraw` puts it back.
* The owner can type a missing own-item price inside a survey (saved to `custom_items`). "Change item" on a work keeps its shape.
* Testing with real client drawings: never leave copies in this repo, it's public.
* Always keep the "Indicative desktop survey…" wording and the EA and OS credits on every sheet.
* The tools page links to the survey and pricing pages (Dec 2026). Not done yet: Plant ID inside Map Quote and Site Pack (ask Alan first, as these already work).

## CURRENT PRIORITY: make every feature work properly first

Work through these one at a time, and test each before moving on:

**BLOCKER (partly done):** Move Supabase organisation to alan@thelakesgardener.co.uk.
* Done (Dec 2026): Alan is now an Owner of "The Lakes Gardener" Supabase organisation.
* Still to do: switch Claude's Supabase connection to Alan's account. Collette's account stays in the organisation until then; remove it only after the switch.

Remaining Supabase set-up:
* Set up Resend as Supabase's email sender (Authentication → custom SMTP). Supabase's built-in email has a low limit ("email rate limit exceeded") that would stop customers signing in.
* Add this line to the Magic Link email template: `Your sign-in code: {{ .Token }}` — then the code sign-in can be built.
* DONE: Pl@ntNet key stored by Alan as the Supabase secret `PLANTNET_API_KEY` (never in the code).

1. Garden plants and care section (in the tools app) — DONE (tested on Alan's phone, Dec 2026): shared login, client list, camera or gallery photos, plant ID with Pl@ntNet example photos for each match (full-screen, swipe between leaf/flower/whole plant, your photo for comparison). plant-id function is version 4.
   * Sign-in links open in Gmail's own browser, not Chrome, so the tools stay signed out. Planned fix: sign in with a code typed into the page. Do NOT build on the code until Alan has added `{{ .Token }}` to the Supabase Magic Link email template; keep the link sign-in working as it is.
2. Map quote — needs updating.
3. Scheduling app — run and test end to end, especially sending invoices and receipts.
4. Site Pack — needs tweaking.
5. Move the app onto my own Supabase — partly done: Alan is an Owner of the organisation; see the BLOCKER at the top for what's left. Netlify is disconnected (done by Alan, Dec 2026).

## Paid tiers

* Not decided yet. Decide once all features work properly. Don't build payment/subscription code until I say so.
* Plan groups shown on the tools page (hub/index.html, "Upgrades"; prices still to set):
  * **Core** (every gardener): clients, schedule, visits; invoices & receipts by email; team logins (gardeners only see their work); Map Quote: measure and estimate.
  * **Lawn & treatments** (lawn care specialists): quote from the satellite map; price per m² per treatment; confirm size on first visit (tolerance); seasonal treatment schedules (next).
  * **Plant care** (maintenance gardeners): photo plant ID; plants saved per client garden; UK care calendar by month; monthly task list for visits.
  * **Design & site** (designers & landscapers): DWG/DXF/PDF plans on site, offline; revisions with superseded warning; pins, photos, replies between site and office; measure, edit, export DXF at true coordinates.

## Roadmap ("On the list" on the tools page — keep both in step)

Done:
* Site Pack with native DWG, offline, sync between site and office.
* Plant ID and care plans, with example photos for each match (working, Dec 2026).
* Map Quote (standalone; saving quotes to clients is next).

Next:
* Bulk price changes across repeat customers.
* Seasonal repeat schedules (feeds, treatments in chosen months).
* Job costing: quoted vs actual hours per client.
* Enquiry auto-reply (coverage areas, rough prices, quote requests).
* Client portal: approve quotes, revisions and changes.
* Site diary and snag list with sign-off before the final invoice.
* UK plant library with availability checks.
* iPhone App Store version (iPhone users can add the web version to the home screen today).

## Rules for working on this project

* Don't break what already works. Test before saying something is done.
* Explain any cost (subscriptions, paid services) before adding it.
* When a decision is made or a to-do item is finished, update this file.
