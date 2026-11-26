# The Little Fridge — UI refinement and shared inventory decisions

Date: 26 November 2026

## Changes in this package (not deployed)
- Shorter form header, reduced vertical spacing; minimum field height 46 CSS pixels.
- Fixed bottom bar with Cancel and Save side by side, safe-area padding and bottom content clearance.
- Long footer removed; inventory explicitly says Demo inventory · Shared by all visitors.
- Existing five fields and enum values retained.
- In-app Back, Cancel and brand navigation ask before discarding changed input. Rejecting the confirmation preserves the form; accepting leaves stored data unchanged.
- Cancel restores previous inventory scroll and connected trigger focus.
- Browser Back, refresh/close protection, soft keyboard overlap, zoom and actual mobile rendering remain unverified. No browser history routing was added.
- This package also includes earlier local-only safe API diagnostics and form guidance.

## Executed checks
13 Node tests passed (0 failures). Includes real Mongoose field validation with injected in-memory persistence and jsdom interface tests. No real Atlas connection in this automated run.
New checks: stay on dirty edit; discard edit via Cancel; block brand navigation when discard rejected; unchanged form exits without a prompt; two same-name foods in Fridge and Freezer have separate IDs; editing one quantity leaves the other intact; cancelling new entry creates no record.
These are developer checks, not human usability findings or a completed persona walkthrough.

## Current sharing behavior
No application login, household membership or invitation exists in this source. Visitors use the same inventory. Netlify/Google administrator login is not application authentication. Do not present this as private household sharing.

## Intended household design (proposal, not implemented)
Each person signs in with their own account. One person creates a household and invites another using an expiring single-use invitation. Invite acceptance requires sign-in. Members share household-owned food records. Server verifies identity and membership on EVERY read/create/update/delete and derives the permitted household; a client-provided household ID alone is never authorization. Only the owner manages invites/membership; all current members can manage food. A removed member immediately loses access. Current main form still has five food fields; backend householdId/createdBy/version are metadata.
Separate households must be isolated; sharing a site URL alone must not grant access. Membership in a household does not identify an individual food owner.

## Duplicate food decisions
Already allowed: two records with identical food names, including one per location. There is no duplicate warning or automatic merge, no create idempotency and no product identity beyond user-entered fields. Same-name foods may differ in brand, package size or owner. Proposal: when all five relevant values suggest a duplicate, offer a warning and explicit choices, never silently merge or forbid; define quantity semantics with a real participant first.

## Required next checks
1. Two real accounts A/B in household H1: A creates; B refreshes and sees same record ID; B edits; A refreshes and sees change.
2. Account C in H2 cannot list, update or delete H1 records, even by manually submitting their IDs. Anonymous access rejected.
3. Invitation expiry/reuse, removal, sign-out and server authorization. No results claimed yet.
4. Concurrent edits: stale version rejected with 409 and refreshed values shown, rather than silent overwriting. Not implemented in production.
5. Timed-out create must not duplicate on retry; persistent request keys required. Not implemented in production.
6. Same-name food across locations: test separate records with a real participant against the alternative model. No preference data exists yet.
7. Mobile: 320/390/430 CSS px; 200% zoom; keyboard open; error message and last field can be scrolled above bottom bar; both actions reachable.
8. Save while filtered: current implementation clears filters and returns to list top. Decide whether retaining filters and focusing the edited record is clearer. Not changed by this package.
9. Browser Back and refresh with dirty input; legacy required fields; read failure after successful save; failed save retains input.
10. Atlas network access: current temporary rule is not a lasting production network design.

## Deployment
Source package, not a static-public-only upload. Keep MongoDB URI only in Netlify environment variables. Never upload .env or paste it into the browser. This package contains no .env, node_modules or .netlify folder. Existing production URL has not been changed by this task.
