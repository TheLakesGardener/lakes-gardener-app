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

## HANDOVER

Written for a fresh Claude Code session. State on the evening of 4 December 2026. Everything built so far is live.

### Start here

* Folder: `C:\Users\alan\Documents\lakes-gardener`. `app\` = this repo (public, live from `gh-pages`). `website\` = the business website (private repo). `notes\` = private notes, test tools and reports (branch `private-notes` of the private website repo).
* Ignore `C:\Users\alan\Documents\CLAUDE.md`. It's an old set-up job for another project (tf2u-keepalive) and it's already done. Don't run it again.
* Git is `C:\Program Files\Git\cmd\git.exe`. GitHub CLI: `%LOCALAPPDATA%\Programs\gh\bin\gh.exe` (signed in as TheLakesGardener). Neither is on PATH. There's no Python, Node or Java; Perl works in Git Bash.
* The app is plain HTML and JavaScript with no build step. Files use Windows line endings: keep them.
* When a survey file changes, raise the number in `survey/sw.js` (now `survey-v13`) so phones get it. After pushing, wait for GitHub Pages and check the live file matches.

### How to report to Alan

* Plain English, short, exact clicks. Say what was tested, how, and what wasn't.
* For anything long, add a numbered section to `C:\Users\alan\Downloads\claude-code-report.md` (Alan's other Claude chats read it). Next is section 21. Keep "HANDOVER" at the top up to date.
* Ask before changing anything that already works, before pushing (it goes live), and before anything that costs money.
* Never ask for keys or passwords in chat. Tests must never save files to Alan's Downloads or touch the real database.

### Files and folders

| Where | What |
|---|---|
| `index.html` | Main app: schedule, visits, invoices, customers, settings, sign-in. `APP_VERSION` makes open copies reload |
| `hub/` | Tools page: links to every tool, upgrades, roadmap |
| `survey/` | Site survey. `survey.js` = the page, `levels.js` = LiDAR heights, `topo.js` = topo sheets, `step.html` = client's door step page, `buildings/` and `roads/` = OS open data, `flown.json` = year each area's LiDAR was flown |
| `pricing/` | Owner's pricing page. `calc.js` = all the quote sums |
| `site-pack/` | DWG/DXF/PDF viewer, works offline. `lib/dwgview.js` is also used by the survey |
| `garden/` | Plant ID and care plans |
| `map-quote/` | Measure on the satellite map |
| `plants/search.js` | Plant name search |
| `supabase/functions/` | Server functions (below) |

### Database (Supabase `vrhxjbureynpkrohbnww`, London)

Every table has row-level security. Never turn it off.

| Tables | Who can use them |
|---|---|
| `customers`, `visits`, `schedule_items`, `invoices`, `settings` (details are in the `data` column) | The owner's own rows only |
| `allowed_emails` | Nobody directly. `is_allowed()` checks it: only listed emails can be owners |
| `team_members` | Owner manages it. A member can read their own row |
| `email_log`, `import_inbox` | Own rows |
| `rate_card` (103 items, base rates) | Owners read. Nobody edits it from the app |
| `company_pricing`, `price_zones`, `custom_items` | Owner only |
| `annual_increases`, `pricing_log` | Owner reads |
| `survey_projects`, `step_requests`, `garden_plants`, `sp_sheets`, `sp_revisions`, `sp_items` | Owner and team |
| `survey_private` (typed tree prices) | Owner writes. Staff read only if they're allowed to see prices |
| `issued_quotes` | Owner adds and reads. Nobody can change or delete one |
| `company_plan` (topo sheets on/off), `plant_library` | Owner and team read |

* Database functions: `is_allowed`, `sp_owner` (whose data a person works on), `can_see_prices`, `price_list(zone)` (final prices), `pricing_context` (settings), `set_annual_increase` (April only), `crew_*` (what gardeners can see and do), `garden_customers` (client names for the team), `step_open` and `step_answer` (the only two that work signed out, with a one-off code).
* Private file storage: `site-pack` (drawings) and `lidar` (heights, only reachable through the `lidar` function).
* Server functions: `send-document` (invoice and receipt emails), `team-member`, `plant-id` (needs secret `PLANTNET_API_KEY`), `lidar`. Before editing one, compare the repo copy with the live one.
* All database changes are kept in Supabase's migrations list (15 so far). Use a new migration for each change. Backups of the structure are in `notes\`.

### Pricing rules agreed with Alan

* The rates live ONLY in the Supabase table `rate_card` (Landscape Library 2026, for members' own use). This repo is public: never put the rates or specification wording in it. Selling the app to other firms needs Landscape Library's permission.
* Everything is stored ex VAT. Order: base rate → April increase → owner markup (overall or by category) → zone % → fixed zone charges (per vehicle per day, or per delivery, shown as their own lines) → VAT.
* Business = ex VAT with VAT added at the end. Residential = including VAT. No VAT at all unless "VAT registered" is on.
* The April increase can only be set from 1 to 30 April, and past years are kept. Other changes can be made any time and are logged. Quotes already issued never change.
* Clients see final prices only, never the markup or zone %.
* Gardeners and staff do NOT see prices. The owner can switch them on (`staff_see_prices`, off by default), and even then staff only get final prices. The database enforces this.
* Own items (`custom_items`): price as typed plus the zone %, with no markup or April increase. The owner can type a missing price inside a survey.
* Single plants: Existing = free. Remove = canopy area at the top of its size band × the clearance rate. Renovate = 60% of Remove. Trees 4 m+ (`isTree`) never get an automatic price: the owner types the tree surgery price, and the quote is blocked until then.
* Steps: the rate covers 170 mm risers; taller ones cost more and shorter ones less. Deck gate is priced per gate. Floating bench (item 22) stays per metre run for now.
* Soil: 1.4 t per m³, bulk bag 0.7 m³. Skips: 4.6 m³, bulking Dry 10%, Normal 20%, Wet 30%. The skip count goes on the schedule of works, not on the price. All of these are settings.
* Maintenance = own items with work type `Maintenance`, priced per visit and kept out of the one-off total. Accepted quotes add unpriced visits to `schedule_items` (ids start `mq_`), so the customer's own price (Monthly contract) is what's charged.
* A second quote on a survey is the final quote: `CALC.compare()` shows what changed before it can be issued.

### Survey rules and how it works

* A survey can be done on the satellite map or on a Site Pack drawing. Drawings are drawn in pieces (`drawingLayer`), only what's on screen.
* Surveys are saved on the device first, then sent to `survey_projects` when there's signal.
* Opens on the Survey plan (every plant at true scale). The Design plan hides Remove plants and shrinks Renovate ones by 30%.
* + Plant: one tap places it. + Work: shape → work type → item → price (types are grouped in `WORK` in `pricing/calc.js`). "Change item" keeps the shape.
* Garden's "Place on a site plan" passes the identified plant to the survey page through `lg_place` in the browser's storage (kept 2 hours). Plants placed this way have `wide`, their exact spread, which sets the drawn size only. Prices still go by size band.
* Surfaces (`kind:'surface'`) are never priced themselves: "Price work on this" makes a work item that follows the shape. Suggested surfaces (`guess`) and trees found from LiDAR (`auto`) are never priced or exported until confirmed. "Not there" positions are kept in `gone`.
* Desktop mode is the same page, never a separate version. Under 768px = phone, 768px and over = design tools, 1200px and over = everything visible.
* Phones: the panel is a bottom sheet (`sheet()`: 0 tabs only, 1 half, 2 full). `startDraw` collapses it and `stopDraw` puts it back. Map Quote has its own copy of this.
* `signInLock`: sign-in must never wait forever on another open page. Use it in any new `createClient`. Pricing and survey use the one in `pricing/calc.js`; the main app, Site Pack, Garden and tools page have their own copy.
* Plant library: 9,729 plants in the private table `plant_library`, rebuilt from Alan's Vectorworks 2026 data because the earlier 11,348-plant file couldn't be found. The licence hasn't been checked. Never put it in this repo.

### Levels, topo sheets and LiDAR

* Heights are Environment Agency 1 m LiDAR. The page looks on the phone first (its own device database, `lidar`), then asks the `lidar` function, which uses the private `lidar` bucket or fetches from the EA and saves a copy. If that fails, the page asks the EA itself.
* Files are 500 m squares, grouped in 5 km tiles. Saving stops at 800 MB (the free plan holds 1 GB). The EA allows only about 20 requests a minute.
* Preloaded: Windermere and 15 km around it, including Kendal (42 tiles, 4,200 files, about 430 MB). Finished on 4 December, and the preload job has removed itself. "Save Kendal for offline" (`AREA` in `survey/survey.js`) also puts Kendal on the phone, with building and road outlines in the `survey-data` cache, which must survive service worker updates.
* Always label levels "Approximate – EA LiDAR, confirm on site" and credit "© Environment Agency".
* Finished floor level = 0.00 (`ffl`), set seven ways: Estimated, Steps, Client measured, From drawings, Measured, Laser-calibrated, Topo. The first three put "Levels to be confirmed on site" on quotes.
* Decks: planning warning over 300 mm, guarding over 600 mm (both editable; no 450 mm trigger). Guarding adds the handrail item (19) to edges that aren't against a wall.
* Topo sheets (`survey/topo.js`) are built from LiDAR and OS open data and saved into Site Pack's own storage as `topo-sheet.dxf`. Their edges must match what `dwgview.js` works out, or positions shift on other devices. Always keep the "Indicative desktop survey…" wording and the EA and OS credits.
* Road edges are guessed from the road's name or number (`ROAD`), because OS open data only has centre lines. Widths can be edited.
* A drawing can lie over the map: automatic if it's on the national grid, otherwise by lining up two points. Levels on a drawing override LiDAR.
* Topo sheets are a premium feature (`company_plan`). No payments yet.

### Known issues

* The old Android apps (`LakesTools.apk`, `SitePack.apk`) are out of date, and this PC can't rebuild them. Use the live site in Chrome.
* Email sign-in links can open in Gmail's own browser, so the tools stay signed out.
* A survey is saved whole, so offline edits on one device can replace edits made on another (seen in the code, not tested). Stage 2 of the plan fixes it.
* Saving several own items on the pricing page isn't all-or-nothing: if signal drops halfway, trying again could add one twice.
* Trees from LiDAR are estimates: close ones merge, hedges can look like trees, new sheds can look like trees. Flat lawns can be suggested as hard surfaces.
* Building outlines cover the Lakes and nearby towns only. LiDAR can be several years old. Satellite pictures need signal.
* Only 4,406 of the 9,729 plants have a size, and some names are untidy.
* Lines drawn in Site Pack's own editor don't feed the quote. Draw works in the survey.

### Not tested yet

* Dragging the bottom sheet with a finger on a real phone. Any iPhone.
* Most survey features with Alan's real login (tests use a pretend login and server). Confirmed on the real phone: signing in, saving a survey, opening the pricing page, LiDAR levels and maps at Kendal.
* The full "Save Kendal for offline" download signed in, offline use on site, and a laser check against LiDAR.
* Syncing a topo sheet to a second device, opening the newest sheets in Site Pack, the topo price field, and "Install app".
* Accepted maintenance visits in the live schedule, and photo plant ID inside a survey.

### Unfinished

* Own-item prices are all set (4 December). Pruning is per hour: type the hours as the amount. Small lawns use their own item, as the app has no minimum charge.
* Plant ID, offline drawings and office sync (plan in section 17 of the report): stage 1 is live (4 December). Week of 7 December: stages 2 and 5, the offline unidentified-plant pin and a sync indicator. Stages 3, 4, 6, 7 and 8 wait until Alan asks.
* Agreed: staff can create new surveys, but edits to an existing client's plan need Alan's approval (the database doesn't enforce this until stage 4). Topo sheets are the offline background for now; check EA aerial photos for Cumbria later. Alan approves anything with a price, staff approve work only.
* The feature list under CURRENT PRIORITY in `CLAUDE.md`. The Supabase and email set-up there is on hold until Alan says so.
* Kendal phone test: signal problems, and some tools wouldn't load. Alan is re-testing at 9am on 5 December 2026 and will give exact details then.
* No payment or subscription code until Alan says so.

### Testing

* `notes\tests\README.md` explains the pretend login and server. `notes\build-scripts\` made the OS data and plant library.
* Never leave test files or copies of client drawings in this repo: it's public.

## CURRENT PRIORITY: make every feature work properly first

**🚨 HARD DEADLINE: Jobber's next pay run is 23 December 2026 ($78 USD/month, Core Plus plan; Jobber bills on the 23rd of each month). Aim to finish by 21 December so Alan can cancel Jobber before it charges.**
* It is imperative that the scheduling, invoicing and receipts app is fully tested and finished BEFORE this date, so Alan can cancel Jobber and use our own app from then on, saving the monthly fee.
* Everything else waits until this is done. If the date looks at risk, tell Alan straight away in the report.

**NOW (agreed 4 Dec 2026, starts Sunday 6 Dec, after the Saturday demo): hone the existing scheduling, invoicing and receipts app so it's sellable to other gardeners and landscapers.**
* Do NOT rebuild it. Work on the app as it is.
* Keep all of Alan's real customers and data untouched.
* Never email a real customer while testing. Use a test customer with Alan's own email address.
* First a review only, with no changes, written in the report: what works, what's buggy, what's clunky, and what's missing to sell it. Most serious first (wrong money or lost visits at the top), with a time for each. Alan chooses what gets done.
* Also on Sunday's review list (left over from the 5 Dec demo fixes, report section 20): raw error messages in the other tools (Garden "Could not load your clients", Pricing "Not saved", Site Pack and the tools page sign-in); empty surveys that were started on a drawing are still kept; confirm with Alan that the faint text behind + Work / + Surface has gone (it was taken to be the map credit); clear the 3 old empty surveys listed in section 20 if Alan agrees.

The plant ID and offline stages planned for the week of 7 December come after this, unless Alan says otherwise.

**Next week (added 5 Dec 2026, after scheduling and invoicing):**
* "Prepare this site for offline": type a postcode before the visit and save that site's map position, levels, buildings, roads and an offline OS map background onto the phone.
* Offline Cumbria postcode lookup using OS Code-Point Open.
* An OS map background to fill blank satellite areas when offline.
* GitHub history clean-up (F2), agreed 5 Dec 2026: next week, after the Sunday scheduling review, and only with Alan there. Make a full backup first (a complete copy of the repo, every branch and tag, kept off GitHub), and check that the backup opens before rewriting anything. Not before then.

Earlier list:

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
2. Map quote — needs updating. Phone layout done (bottom sheet, Dec 2026).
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

## FINAL STAGES: SALE AND STORE PUBLICATION

**Permanent section: never remove it. Only tick items off as they're done.**

Facts agreed 3 Dec 2026:
* Wrap the app with Capacitor for Google Play and the Apple App Store.
* Costs: Apple Developer $99 a year, Google Play $25 once.
* Google: a new personal account must run a closed test with 12 testers for 14 days before going live. Alan has 8 testers ready and is finding 4 more.
* iPhone builds need a Mac or a paid cloud build service. This laptop also has no Android build tools yet.
* Apple rejects apps that are just a website in a wrapper. Offline drawings, camera plant ID, GPS plant mapping and notifications are the native features that justify it.

Stages, in order (after the current feature work):
* [ ] **F1. Licences:** Landscape Library permission for rates, Vectorworks licence for plant data, Pl@ntNet paid plan when selling to other firms. **Must fix before sale:** LibreDWG (Site Pack's DWG reader) has a GPL-3.0 licence. Replace it, or get proper advice first.
* [ ] **F2. Code protection:** decide on a private repo and where the test site is hosted, and clean up the GitHub history (details in the private notes). History clean-up: next week, after the Sunday scheduling review, with Alan there and a full backup first (see "Next week" above).
* [ ] **F3. Store-ready app:** Capacitor wrap, app icon, splash screen, offline working, camera, GPS and notifications checked on real phones.
* [ ] **F4. Android:** install the build tools, Google Play developer account, then a closed test with 12 testers for 14 days.
* [ ] **F5. iPhone:** Apple developer account, a Mac or cloud build, TestFlight test.
* [ ] **F6. Store paperwork:** privacy policy, Google data safety form, Apple privacy labels, screenshots, descriptions, support email.
* [ ] **F7. Payments and subscriptions:** no payment code until Alan says go.
* [ ] **F8. Launch,** then the Landscape Library demo and pitch.

## Rules for working on this project

* Don't break what already works. Test before saying something is done.
* Explain any cost (subscriptions, paid services) before adding it.
* When a decision is made or a to-do item is finished, update this file.
