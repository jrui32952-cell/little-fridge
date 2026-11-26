# P2 — V1 to V2 implementation decisions

## User and use case

One caregiver records and checks food already at home before shopping. They may manage food for a child or older adult with dietary requirements. This is a working persona, not a validated participant profile. The app does not classify allergy risk or assess food suitability.

## V1 preserved

The original desktop prototype had a name/quantity form beside the saved list. Local adding and reading were demonstrated previously. V1 remains a separate project directory and deliverable; it has not been overwritten.

## Why the model changed

A count alone is ambiguous. V2 adds a unit. Type and actual storage location make it possible to narrow the inventory. The same fields now exist in HTML forms, shared allowed values, Mongoose validation, server allowlisting, POST/PUT and card rendering.

No old record is silently relabelled. Missing values remain visibly unrecorded until a caregiver supplies them during an edit.

## Why mobile comes first

Inventory entry may happen near the fridge and stock checks may happen while shopping. V2 therefore makes inventory the landing view and opens adding/editing as separate views. This rationale still needs caregiver testing. The earlier desktop V2 layout remains a design exploration.

## Lifecycle

- Create: form validation → JSON POST → schema validation → database insert → GET list.
- Read: initial load / refresh → GET → validate returned structure → render safe text.
- Update: load all editable values → PUT by selected ID → validation → update → refresh list.
- Delete: explicit confirmation → DELETE by ID → refresh list.
- Filter: combine type and location on the loaded inventory; independent GET query parameters allow database filtering in API tests.

## Failure states

A failed request is different from an empty inventory and from an unmatched filter. A failed save preserves form values. A successful save followed by a failed refresh tells the user not to submit again. IDs, timestamps and connection details are kept outside editable form fields.

## Evidence and limits

Nine automated test groups and 11 localhost HTTP checks passed using database substitutes. Browser rendering, actual Atlas persistence, deployed behaviour and caregiver testing remain unverified. See TEST-RECORD.md for exact boundaries.

## Attribution

Adapted from Harold Sikkema's Resume-Builder-CRUD classroom example. AI assisted with implementation, tests and UI concepts. The project decisions are manual entry, a single-caregiver use case, recorded inventory rather than safety assessment, and a mobile-first flow.
