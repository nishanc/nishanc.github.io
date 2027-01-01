# Case Studies: Full-Stack .NET / Angular Engineer

**Bourque Logistics · October 2024 – present**

I work on TCMS, a multi-tenant logistics platform that industrial shippers use to manage ISO tank containers, rail and road equipment, orders, trips and shipping documents. Each customer has its own SQL Server database. A shared set of web apps and one Azure Functions integration layer sit in front of all of them.

**Stack:** C# / ASP.NET Core (.NET 8), Entity Framework Core, SQL Server, Angular, DevExtreme, Azure Functions, Azure Queue Storage, Application Insights / Azure Monitor, Keycloak (OpenID Connect), Azure OpenAI, SignalR, MapLibre GL

**In numbers:** 186 merged pull requests and 480+ commits across 90+ tracked work items, from production bug fixes to new third-party integrations.

## Contents

1. [Port terminal data integration](#1-port-terminal-data-integration)
2. [IoT GPS tracking, from device sync to a live 3D map](#2-iot-gps-tracking-from-device-sync-to-a-live-3d-map)
3. [Making the integration layer multi-customer and reliable](#3-making-the-integration-layer-multi-customer-and-reliable)
4. [Keeping each customer's data separate](#4-keeping-each-customers-data-separate)
5. [Faster, sturdier sign-in during an SSO migration](#5-faster-sturdier-sign-in-during-an-sso-migration)
6. [An in-app AI assistant that can see the page](#6-an-in-app-ai-assistant-that-can-see-the-page)
7. [Performance work across the stack](#7-performance-work-across-the-stack)
8. [Other notable work](#other-notable-work)

---

## 1. Port terminal data integration

*Oct 2025 – Dec 2026 · Azure Functions, REST / OAuth 2.0, SQL Server, Angular*

> Orders now fill in their own port data: last free day, holds, hire status, gate activity and vessel dates come straight from the terminal's API on a schedule.

**The problem.** Orders for containers moving through a major US port depend on data that lives only in the terminal operator's system: last free day, on-hire and hold status, gate appointments, ingate, cutoffs and vessel dates. None of it reached the orders on its own.

**What I did.** I designed and built the integration end to end. A colleague owns the upstream SQL job that queues the orders to look up.

- Built a scheduled Azure Function that authenticates with OAuth 2.0 client credentials and queries the terminal's REST API for bookings, gate appointments, gate transactions, container units and vessel visits. It merges the results and writes them back to each order.
- It works through requests in batches of 150 and remembers its position between runs.
- Added the new fields to the Orders grid, plus a booking-references panel that shows them where planners already work.
- Worked through the mapping rules with the business. Examples: which date counts as the gate-pass date (the trucker's requested time, not the record's last change), how to report equipment owner and operator, and data the port must never overwrite, such as the ETA.

**Hardening it in production.** A year later I reviewed how it behaved in production and made it sturdier:

- **Imports as well as exports.** The bookings endpoint covers exports, so imports are looked up by container and matched on the bill of lading.
- **Expiry rules.** Requests expire 7 days after the last free day for imports, 9 days after the estimated departure for exports, and after 60 days without an answer.
- **Outages are not "no data".** A failed lookup leaves the request for the next run instead of expiring it.
- **Retries.** Lookups try up to 3 times on timeouts, 408, 429 and 5xx, with a 20-second limit on each attempt. A run stops after 3 failures in a row.
- **Careful with credentials.** Token requests go straight to the identity provider, and tokens are kept out of failure logs.
- **Alerts.** Warnings and errors now feed an Azure Monitor alert that emails the dev team. The import also warns when no new request arrives for 7 days.

**Result.** Port data lands on orders automatically. Outages and stalled feeds trigger an alert.

---

## 2. IoT GPS tracking, from device sync to a live 3D map

*Feb 2026 – Dec 2026 · Azure Functions, Queue Storage, webhooks, ASP.NET Core, Angular, MapLibre GL / WebGL*

> I connected a GPS telematics vendor to the platform, built a QR-code flow to link a tracker to an order in the field, and prototyped a live 3D map of the fleet.

**The problem.** The company began fitting equipment with GPS trackers. Accounts, fleets, devices and users had to stay in sync with the vendor, location events had to arrive without loss, and someone in the field needed a quick way to tie a tracker to the shipment it travels with.

**What I did.** I built the services and the UI. The database tables were built with the SQL team.

- **Sync.** Built reconciliation services for accounts, fleets, devices and users. Each compares the vendor's API with our database, applies the difference, and records telemetry for every call.
- **Ingestion.** Built a webhook callback that lands GPS positions, including ground speed. When the database write fails, the event goes to Azure Queue Storage and is retried instead of lost.
- **Device Link.** Built a QR-code generator for admins and a linking page: scan the code, pick the carrier and order, and confirm. Re-linking a device that is already in use is handled, and access is controlled by a new permission and role.
- **Server-side paging.** I moved an admin grid with **hundreds of thousands of rows** to server-side paging, so it fetches one page plus a total count. Query time dropped from about 522 ms to about 175 ms, and the response shrank to 10 rows. I also made filtering case-insensitive on case-sensitive databases.
- **Device Map (prototype).**
  - A full-screen MapLibre 3D globe shows a 3D truck for each tracker, drawn by a custom WebGL layer and glTF parser. Trucks are coloured by how fresh their position is, point along their heading, and support clusters, accuracy circles and up to 31 days of track history.
  - Estimated movement follows the roads in the map's own vector tiles. On staging this **halved the median error** at the next GPS fix, from 322 m to 155 m.
  - When a fix arrives without a usable heading, the map computes the bearing from recent fixes.
  - A second tab shows tractors from another telematics provider (Samsara), live and linked to their trips. Positions are cached for 15 seconds and shared across users.

**Result.** The vendor sync services shipped in a release and in-field linking is merged. The map is a working prototype.

---

## 3. Making the integration layer multi-customer and reliable

*Feb 2025 – Dec 2026 · Azure Functions, SQL Server, Azure Queue Storage, Azure Monitor*

> One Function App runs every third-party integration for every environment. I made it serve many customers safely, added an automated carrier-tendering pipeline, and made failures visible.

**The context.** A single Azure Function App hosts the platform's integrations: the port terminal, two GPS providers, carrier tendering and scheduled automation. It chooses the target database at runtime. I'm the main contributor to it.

**What I did.**

- **Multi-customer support.**
  - Replaced nine copies of the target-resolution logic with one registry that maps each target to a customer.
  - API keys and batch positions are now per customer. Each GPS event goes to the customer that owns the device's fleet.
  - Added guardrails: a run stops if two targets point at the same database, and automation jobs refuse to run against production.
  - Existing behaviour was preserved through settings. I wrote docs for adding a customer, troubleshooting and deployment.
- **Automated carrier tendering.**
  - A SQL-backed outbound queue allows one open request per group (enforced by a unique filtered index) and uses claim tokens and backoff.
  - Three timer functions sweep, drain and clean up the queue.
  - The drain reuses the web app's tendering service, so automatic and manual tendering can't drift apart.
  - Each job works only with its own customer's database, and stops if it can't reach it.
  - Failures are classified as transient or terminal, so only transient ones are retried.
  - It shipped switched off behind per-environment flags.
- **Reliability.**
  - Durable queue-based retry for failed callbacks.
  - Logs that identify the function that wrote them.
  - Inline SQL across six integrations moved into stored procedures (63 files).
  - Azure Monitor alert rules that email the dev team.
- **Samsara telematics.** This grew from a 2025 console app that pulled location history into imports of vehicle trips with driver and co-driver IDs and drivers' live hours-of-service clocks. No phone or licence data is stored, driver responses are never logged, and API keys are kept out of failure logs.

**Result.** Adding a customer is now configuration plus a documented checklist rather than code changes, and a failing integration raises an alert.

---

## 4. Keeping each customer's data separate

*Jun – Aug 2026 · ASP.NET Core, EF Core, concurrency*

> I strengthened the separation between customers in the shared web apps, from sign-in to caching, and shipped it together with a new customer's production database setup.

**The context.** Each customer has its own database, while the web apps in front of them are shared. Every request, cached list and saved setting has to stay with the customer it belongs to, and that matters more with each customer the platform takes on.

**What I did.**

- Built per-customer caching for lookup lists (business groups, commodities, trip criteria, location types), using `ConcurrentDictionary` with a lock per database and double-checked refresh. Clearing the cache clears it for every tenant.
- Tied the home-page comments to the signed-in user and their active database.
- Made the per-request database choice explicit, starting with the user's own database.
- Made saved grid layouts load from the user's own database from the first sign-in.

**Result.** The work shipped in the same change that brought a new customer's production database online.

---

## 5. Faster, sturdier sign-in during an SSO migration

*May – Dec 2026 · Keycloak / OpenID Connect, ASP.NET Core, Angular*

> I was one of three main developers moving the platform to Keycloak single sign-on. My parts were the permission model, session handling across tabs, and making sign-in faster and easier to diagnose.

**What I did.**

- **Kept a long-running migration branch current.** I merged the main branch into the migration branch and wrote a sync playbook, including an audit step for the sign-in code.
- **Moved from roles to claims.**
  - Permissions are now claims mapped to roles, checked by a `hasClaim` route guard and by server-side attributes.
  - I wrote the migration step that gives existing roles the claims they need.
  - I tightened access to role information.
- **Sessions across tabs.**
  - Activity in one tab keeps the others alive, and signing out in one tab signs out the rest.
  - Tabs showing a different user reload.
  - Expired stored tokens trigger a fresh sign-in instead of loading an app whose API calls would fail.
  - Browsers that block site storage get a clear message instead of an endless spinner.
- **Faster sign-in.**
  - Signed-out users used to download about **5.4 MB** of compressed scripts before the Keycloak redirect even started. It now starts from the **13 KB** polyfills chunk.
  - A one-shot watchdog recovers a stuck splash screen after 30 seconds, with a 2-minute guard against reload loops.
- **Sign-in telemetry.** Sign-in, sign-out, and the points where Keycloak sign-ins stall, are abandoned or fail are all logged to Application Insights, so support can see where a user got stuck.

**Result.** Signed-out users reach the login page without waiting for the main app to download, sessions stay consistent across tabs, and sign-in failures can now be diagnosed.

---

## 6. An in-app AI assistant that can see the page

*Dec 2026 · Azure OpenAI (Responses API + file search), ASP.NET Core, Angular signals · prototype*

> I built a prototype help assistant that answers "how do I…?" questions from the product's own help docs, points at the exact control on screen, and can make simple view changes for the user.

**What I built.**

- **Grounded answers.** An ASP.NET Core service calls Azure OpenAI with file search over a vector store of help docs. Answers follow a strict JSON schema with steps, sources, a target page and an optional guided tour.
- **Streaming.** Answers stream as NDJSON rather than server-sent events, because the web server's dynamic compression held `text/*` events back. The Angular client reads the stream through `HttpClient`, so the existing auth interceptors still apply, and a partial-JSON reader shows the answer as it forms.
- **The UI.** A floating, draggable assistant that docks to the screen edges.
  - Drop it on any field, button, column or section to ask about that element.
  - **Show me step by step** highlights each control in turn.
  - **Do it for me** makes view-only changes: show or hide a column, open the column chooser, go to a section, clear filters.
- **Page awareness.**
  - Each question carries a snapshot of the screen with labels and state only, never record values.
  - A build step parses Angular templates with `@angular/compiler` to generate "UI maps", so the assistant can also guide users on pages they haven't opened.
  - The server keeps a step's on-screen target only if that control really exists in the snapshot.
- **Security review.** I reviewed it against the **OWASP Top 10 for Agentic Applications** and the **OWASP LLM Top 10**, and added three protections:
  - Page content is passed to the model as fenced, untrusted data, which guards against prompt injection.
  - Only answers backed by the help docs show model text, and answers containing links, emails or phone numbers are withheld.
  - Guided tours never highlight delete controls.

  It also has a per-user allow-list, a rate limit, a daily cap, and keys kept out of config files.
- **Evaluation.** I wrote an eval harness that scores answers against recorded screens: whether a question is covered, whether steps land on the right controls, and whether "Do it for me" picks the right action. It also tracks token cost.

**Result.** The latest eval run scored **70 of 70** on coverage at about **$0.003 per question**, and 96 unit tests pass. It is a working prototype, not yet released.

---

## 7. Performance work across the stack

*Jan 2025 – Oct 2026*

- **Slow record selection on the Orders grid.** Reworked how the order detail model is loaded and mapped. This was one of my first larger fixes.
- **Initial bundle size.** Moved Excel export, PDF, print and screenshot libraries (exceljs, pdf-lib, pdf.js, html2canvas) into chunks that load on demand and preload in the background when the app is idle.
- **First paint.** Replaced the icon-font spinner on the splash screen with pure CSS/SVG, converted images to WebP, and tuned response compression.
- **Oversized grids.** Moved them to server-side paging (see study 2).
- **Azure SQL stability.** Disabled MARS on Azure connections, raised command timeouts, and fixed timeout settings that leaked between queries by restoring them in `finally` blocks across 14 files.
- **Cross-page navigation.** Made the links between Orders and Trips faster.

---

## Other notable work

- **Default transit and segment times (2025).** My first large full-stack feature: services, repositories, mappers and DevExtreme admin screens, with unsaved-changes protection and duplicate-criteria validation.
- **Real-time updates with SignalR.** A tender simulator that updates live when the integration layer processes a carrier's reply, and a Trips-page prototype that shows when another user edits, deletes or comments on the trip you have open. Both use a tenant-aware hub with one topic per record.
- **Carrier spot-bid rework.** Normalised storage, synchronous processing and webhook request buffering, with tests.
- **.NET 8 upgrade** of the document-management application.
- **CI/CD.** Fixed Azure Pipelines definitions that built twice on every push to the main branch and ran on every branch.
- **Shipping documents.** Fixed Print All and download progress, added upload progress, and set up document cabinets for new customers.
- **Dates and time zones.** Fixed a false "date is in the future" error for users ahead of server time, made dates follow the system date-format setting, and fixed date filtering in grids.
- **Release support.** Helped get a major release ready, with fixes across grids, saved favourites, imports, routes and equipment pages.
