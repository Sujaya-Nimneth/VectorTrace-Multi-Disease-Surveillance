# VectorTrace implementation plan

Reviewed 15 December 2026 at `518b2fc` on `main`. **Changes required before relying on live reports.** The first release should make missing data visible, prevent invalid submissions and stop incomplete reports from looking complete. The findings below describe the original checkout. See the delivery record for the implemented changes and remaining verification.

## Delivery order

| Priority | Change                                     | Dependency                             | Release condition                                    |
| -------- | ------------------------------------------ | -------------------------------------- | ---------------------------------------------------- |
| P0       | 1. Separate demo and live results          | None                                   | Missing inputs cannot produce a live score or export |
| P0       | 2. Make intake and draft recovery reliable | None                                   | Only confirmed, validated fields are saved, once     |
| P0       | 3. Make totals and date windows consistent | Use the unavailable state from 1       | Totals reconcile across reloads and CSVs             |
| P1       | 4. Repair Docker packaging                 | Independent, required for self-hosting | A clean image serves the app and a deep link         |
| P1       | 5. Align navigation and access options     | Use the mode check from 1              | Selections survive reload and work on small screens  |
| P1       | 6. Make job health and retries trustworthy | Share the source status rules from 1   | Partial failures and stale data are visible          |
| P2       | 7. Extend CI and reduce avoidable work     | Add regression tests with each fix     | CI exercises the affected workflows                  |

Ship each numbered change separately. Start with 1, then 2 and 3. Work on 4 independently if Docker is in use. The priorities assume the documented Cloudflare deployment remains primary.

## 1. Separate demo and live results

**Reproduced.** With demo mode disabled and an empty successful database response, [the market loader](../src/hooks/use-market-signals.ts#L61) returned the same array as the bundled fixture, containing 1,710 rows. Missing dates and signals also select mock values. [The public view](../src/routes/index.tsx#L82) discards loading and error states and always says “Live Corridor Snapshot.” [The sidebar](../src/components/Sidebar.tsx#L19) always reports an active feed.

**Also found in source.** [The scheduled writer](../supabase/functions/ingest-market-signals/index.ts#L326) stores a fixed lead of −9 and correlation of 0.62. [The client](../src/hooks/use-market-signals.ts#L239) computes its own result. Those constants describe stored rows and do not establish what appears on screen. The [basket export](../src/components/predictions/PharmaBasketTable.tsx#L51) uses fields populated with [recent maxima](../src/hooks/use-market-signals.ts#L200) under ordinary period labels.

- [ ] Start with a failing non-demo empty-response test. Share one query state across the overview, dashboard and predictions. Track mode, availability and last successful source date separately. Combine loading, error and retry handling for all required queries.
- [ ] Keep fixtures behind demo mode. Label demo screens and exports. When live inputs are incomplete, suppress dependent scores, banners and downloads, retain independent results and offer retry. Distinguish a genuine zero from missing data.
- [ ] Stop publishing placeholder statistics as observed values. Mark historical rows of uncertain origin as unverified. Define one authoritative source for each displayed field, use explicit timestamps and label peaks as peaks in both the table and CSV. Keep unvalidated forecasts clearly identified as experimental.

**Acceptance.** Exercise demo, loading, empty, failed, partial, stale and successful responses with stubbed queries. A failed dependency must never yield a green live indicator. A successful retry must refresh every dependency and restore only the affected panels. Compare downloaded values and headings with the same rendered rows.

## 2. Make intake and draft recovery reliable

**Reproduced.** [Validation](../src/lib/intake-schema.ts#L53) accepts a blank or whitespace latitude with a valid nonzero longitude. [Submission](../src/routes/intake.tsx#L177) then converts it to `NaN`. The default form includes two symptoms. Initializing the cholera form keeps both even though neither is selectable in that form. The schema accepted this combination.

**Found in source.** [Draft restoration](../src/routes/intake.tsx#L53) merges unchecked JSON from one browser-wide key. Discard resets to the original default profile. [Submission](../src/routes/intake.tsx#L191) draws from only 900 identifiers per prefix and year, while [the database](../supabase/migrations/20260512110958_c5668ef7-42d9-4e70-8c0f-af1299e198cf.sql#L11) requires uniqueness.

- [ ] Use one initializer for new, discarded and restored forms. Start optional observations empty. Validate draft shape, version and selected options before rendering. Scope recovery to the current user, expire drafts and clear them on sign-out, discard and success. Never silently attach an old unowned draft to an account.
- [ ] Parse numeric fields once in the schema and write the parsed result. Validate on forward navigation, including step clicks. Focus the first invalid field and preserve earlier entries.
- [ ] Generate a durable unique submission identifier once per form. Reuse it for retries, reconcile ambiguous responses and update the cache from the saved row. Preserve existing public IDs.

**Acceptance.** Test all six initial selections, profile changes, blank inputs, malformed drafts, switching users, discarding, double-clicking and retry after a lost response. No hidden selections, duplicate records or lost edits. A failed save retains the draft.

## 3. Make totals and date windows consistent

**Found in source.** [Queries](../src/hooks/use-surveillance.ts#L88) cap cases and sites at 500 and alerts at 30 before filtering. [YTD totals](../src/routes/dashboard.tsx#L93) and [one-year exports](../src/components/RiskTable.tsx#L49) use that slice. Inserts prepend to the cache regardless of report date. [Market history](../src/hooks/use-market-signals.ts#L64) requests the oldest 2,500 rows. The dashboard also substitutes the full site count when the current 30-day count is zero.

**Reproduced.** In UTC, [the daily curve](../src/lib/epi-curve.ts#L42) put an event from 14 December at 23:55 in the 15 December bucket when viewed at 00:05. It measures elapsed hours but labels calendar dates. Intake also writes onset into the reporting timestamp.

- [ ] Separate small recent lists from complete period totals. Apply filters before limits. Use aggregate queries for totals and deterministic pagination for detail. Request recent history with a stable tie-breaker and order it for display. Until completeness is known, label partial results and disable full-period exports.
- [ ] Keep report time and optional onset date distinct. Retain ambiguous historical dates as legacy values. Pick and label one reporting time zone, provisionally UTC. Share calendar boundaries across tables, charts and exports. Refresh at rollover and exclude future timestamps. Label each change indicator with the period it compares.
- [ ] Invalidate affected totals on changes. Reconcile late arrivals by event time and ID, bound recent lists, and refetch after reconnection. Disable CSV actions while loading.

**Acceptance.** Use synthetic fixtures with 501 matching cases, a matching alert behind 30 unrelated alerts, more than 2,500 history rows and tied timestamps. Compare counts and newest dates before and after reload, a late insert, an update and a deletion. Test midnight, New Year, zero recent sites and a real zero total. Assert CSV contents, beyond the existing [button visibility test](../src/components/RiskTable.test.tsx#L132).

## 4. Repair Docker packaging

**Build verified, container untested.** The production build emitted `.cloudflare/output/` and no `dist/`. [Dockerfile.web](../Dockerfile.web#L21) copies `/app/dist` and runs Vite preview. [Compose](../docker-compose.yml#L7) supplies browser settings only at runtime, while [Vite](../vite.config.ts#L9) embeds them at build time.

- [ ] Keep the Worker build intact. Add a dedicated self-host target with a matching server entry and runtime artifacts. Pass public browser configuration at build time or load it explicitly at startup. Document both deployment paths.
- [ ] In CI, build from a clean checkout, start Compose, check health and request the home page, a nested route and a hashed asset through Nginx. Verify demo and configured builds agree on mode before and after hydration. Tear down after the test.

## 5. Align navigation and access options

- [ ] [The top bar](../src/components/TopBar.tsx#L255) skips URL updates for “All pathogens,” while [predictions](../src/routes/predictions.tsx#L51) gives the old URL priority. Make validated route search the source of truth. Show an explicit overview for “All” or remove that option on single-selection screens. Provide a compact filter below the current desktop breakpoint. Preserve selections through links, reload and Back.
- [ ] [Request access](../src/routes/login.tsx#L64) attempts registration, which [the checked-in configuration](../supabase/config.toml#L171) disables. Show administrator instructions for invite-only installations. In demo mode explain why account actions are unavailable and provide a route back to the dashboard.
- [ ] Verify keyboard operation and narrow layouts. Test direct links with spaces in region names, browser history, clear-filter behavior and demo navigation without a backend. Keep existing Astryx page frames and check focus, labels and error announcements.

## 6. Make job health and retries trustworthy

- [ ] [The scheduled job](../supabase/functions/ingest-market-signals/index.ts#L352) upserts results but inserts alerts again on retries and logs success after an alert write error. Make repeated runs idempotent, record failed stages and distinguish partial completion from success. Test an interrupted write and a same-day rerun.
- [ ] [The admin console](../src/components/admin/AdminConsole.tsx#L104) marks zero out of zero sources as healthy. Its 220 ms target differs from the [log warning threshold](../src/hooks/use-infra.ts#L172) of 250 ms. Display unknown and stale states, label the reporting period and centralize the threshold. Reconcile [published refresh intervals](../src/routes/index.tsx#L44) with actual polling and scheduled jobs.
- [ ] Verify no samples, stale samples, a 230 ms sample and recovery after a failed run. The log, chart and summary should agree for the same measurement.

## 7. Extend CI and reduce avoidable work

- Add hook tests using a fresh QueryClient, a stubbed data client and a fixed clock. Include routes and components in [coverage reporting](../vitest.config.ts#L8). Add isolated migration and Edge Function checks alongside [existing CI](../.github/workflows/deploy.yml#L38). Use synthetic data and no external provider calls.
- Measure the landing page before optimizing. The largest client chunk was 1,206.68 kB minified and 387.05 kB gzip. Investigate the shared entry and defer work used only by unopened tabs. Compare transferred bytes and time to interaction under identical conditions. Bundle size alone does not establish a runtime slowdown.
- Resolve the route Fast Refresh warnings, verify Figtree loading and review Astryx styling findings. Add formatting and Astryx checks to CI. Update setup instructions and claims about supported modes with each change.

## Delivery record

All seven workstreams have implementation commits on `testing-main`. The checklist above records the original review criteria. The following details qualify the scope of verification.

- The public, dashboard and detail screens share an availability-aware forecast query. Tables use latest observations, while signal labels explicitly describe recent peaks. Legacy stored statistics are flagged through an additive migration.
- Intake uses per-account, tab-scoped drafts and retry identifiers. Forward validation moves to the relevant step and focuses the error summary. A simulated lost response, reload, duplicate click and retry produced one logical record. The form invalidates cached queries after success.
- UTC windows and server-side daily aggregates separate year totals from detail pagination. Mock tests exercise tied dates, page caps, filtered alerts, reconnects and CSV values. A disposable PostgreSQL 17 instance verified the four new migrations against a minimal previous schema. This does not replay the entire Supabase history.
- Docker builds a Node SSR target independently from Workers. Chrome exercised mobile filtering, keyboard input, deep links, history, reload, demo access and configured empty responses through Nginx. The configured test used intercepted requests and dummy settings.
- The admin console distinguishes missing and stale readings. A unique event key deduplicates the scheduled market alerts. Edge Functions were type checked. Live provider and scheduler execution remain unverified.
- CI now includes those checks and reports coverage for routes and components. The file-route lint override accounts for TanStack exporting route objects. The Figtree stylesheet returned the requested family. Astryx still flags the external font and native router and Leaflet integration surfaces.
- In a local Chrome run at 390 × 844 with external requests blocked, deferring workspace dependencies reduced landing resource transfers from 591,584 to 533,940 bytes. The first results appeared at about 256 ms and 232 ms respectively in those individual runs. Timing is indicative only.

Apply migrations before deploying updated functions and web clients. A production rollout, live provider validation and review of experimental accuracy are separate from this source change.

## Original verification and rollout

Local checks used Node 22.23.0 for lint, type checking, coverage and build. Formatting passed. ESLint reported 14 warnings and no errors. All 54 tests in 13 files passed. Line coverage was 53.33% for the configured libraries and hooks, with 2.55% for hooks. The production build passed with chunk and CSS source map warnings. `npx astryx doctor --built .` reported 20 passes, three warnings and zero failures.

The review used repository source, migrations, local build artifacts and isolated probes. No live backend, provider, deployed Worker or interactive browser session was tested. The Docker daemon was unavailable. No architecture decision records or game engine configuration were present, so those checks were inapplicable. Forecast accuracy was outside this software review.

For each change, reproduce the failure first and run the existing checks plus its acceptance tests. Apply schema changes through new additive migrations and refresh generated types. Compare a seeded staging run with expected results before enabling dependent UI. If totals diverge or source status is uncertain, keep the affected panel unavailable and roll back its reader while preserving stored records.
