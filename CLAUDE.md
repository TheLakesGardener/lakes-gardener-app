# The Lakes Gardener App — Project Notes for Claude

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
* Hosting: GitHub Pages (moved off Netlify so Claude Code can work on it). Check this if anything looks different.
* Database: Supabase. The app may still be connected to Collette's Supabase account. I now have my own Supabase ("The Lakes Gardener" org, project lakes-gardener, London) — moving the app onto it is a pending job. Check which one the app is using before changing any data.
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

## CURRENT PRIORITY: make every feature work properly first

Work through these one at a time, and test each before moving on:

1. Garden plants and care section (in the tools app) — NOT WORKING, fix first.
2. Map quote — needs updating.
3. Scheduling app — run and test end to end, especially sending invoices and receipts.
4. Site Pack — needs tweaking.
5. Then: move the app onto my own Supabase.

## Paid tiers

* Not decided yet. Decide once all features work properly. Don't build payment/subscription code until I say so.

## Rules for working on this project

* Don't break what already works. Test before saying something is done.
* Explain any cost (subscriptions, paid services) before adding it.
* When a decision is made or a to-do item is finished, update this file.
