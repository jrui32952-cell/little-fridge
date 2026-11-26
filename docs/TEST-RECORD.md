# V2 Test Record — 2026-11-25

## Actual completed checks

- `npm test`: 9 groups passed, 0 failed.
- Real Mongoose validation was used; persistence was replaced with an in-memory test double.
- API checks: five-field create/read/update/delete, exact field allowlist, protected IDs / creation timestamp, invalid and missing fields, enum restrictions, combined read filters, legacy record reads and safe error bodies.
- jsdom checks: add, type/location filters, no matching items, edit all new values, cancel edit, cancel/confirm deletion, save-failure input retention, failed-read vs empty-state distinction, refresh recovery, safe text rendering and legacy missing details.
- Native dialog methods were stubbed in jsdom. These are not real-browser or layout tests.
- `node scripts/check-http.mjs`: 11 checks passed against actual localhost HTTP requests and the same handlers with an in-memory database substitute.
- JavaScript syntax checks completed on production and preview/test modules.

## Not verified in this V2 session

- Real MongoDB Atlas connection, persistence after reload, CRUD and Compass results.
- A deployed Netlify URL or production function routing.
- Real-browser mobile rendering, keyboard / dialog behaviour, and offline test.
- Caregiver participant testing.
- Bruno execution by the user; the 11-request collection is prepared.

## Browser verification limitation

The system Chromium launcher pointed to a missing binary. Playwright's browser download returned HTTP 403. No successful browser screenshot or rendered responsive check is claimed.

## Historical evidence (V1 only)

The student previously showed the local Tinyum quantity-1 card with a saved message. This supports V1 adding and reading; it does not prove the new V2 fields, filtering, live updates or deployment.

## Next live evidence

Use the README acceptance steps. Save actual screen and Compass captures for the same test record before and after editing, refresh and deletion. Record actual HTTP response codes in Bruno. Run caregiver tasks without assuming success.
