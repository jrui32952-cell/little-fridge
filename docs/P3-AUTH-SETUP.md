# P3 authentication checkpoint — 8 December 2026

This branch adds Auth0 SPA login and server-enforced household isolation. It has not replaced the live P2 deployment.

## Implemented and locally checked

- Production inventory and session endpoints reject anonymous requests with 401 before accessing MongoDB.
- RS256 verification checks signature, issuer, audience, expiration, SPA client and human subject.
- Every inventory query includes a household ID verified against stored membership.
- Caregivers can read, add and update; only administrators can remove food.
- Each new household starts empty. Legacy P2 records are not automatically claimed.
- Auth0 client secret stays out of frontend code. Tokens stay in memory.
- The separate localhost preview uses temporary memory data and an explicitly injected preview marker; production API checks are independent of it.

## Auth0 dashboard observed

Tenant: `jiarui-sunny.ca.auth0.com`.
SPA application: The Little Fridge Login Test.
Client ID: `wqOYdEHmqmLY9AOcGOhStlxdi5nA26bD`.
Callback, logout and web origins currently include `http://localhost:3000` and `http://localhost:8888`.

## Before real deployment verification

1. Create or confirm a dedicated RS256 API identifier `https://little-fridge/api` and authorize user-delegated access for this SPA. Do not use a machine-to-machine secret in the browser.
2. Configure AUTH0_DOMAIN, AUTH0_CLIENT_ID, AUTH0_AUDIENCE in Functions environment variables alongside the existing MONGODB_URI. Frontend and backend audience must match exactly.
3. Add the exact verified preview/deployed HTTPS origin to Auth0 callback, logout and web-origin allowlists; keep existing localhost entries. Never use a broad wildcard.
4. Deploy this branch for review, sign in, create an empty household, add a disposable test food and reload. Record UI plus API status without exposing tokens or private account details.
5. Verify a second account cannot access the first household. Confirm caregiver DELETE is 403 and administrator requests for another household's item return 404.

## Scope still outstanding

Real tenant end-to-end login, live Atlas persistence and two-account tests have not passed yet. Member invitation/removal, photo upload, barcode lookup and AI label review are not implemented in this checkpoint. Quantity still uses P2's 1–999 validation; the agreed zero/Used up change remains a separate next increment.

## Evidence

An actual cropped dashboard screenshot records the localhost allowlist. Automated tests cover cryptographic verification and scoped APIs with isolated dependencies; these are not evidence of real Auth0 login or live MongoDB persistence.
