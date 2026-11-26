# The Little Fridge — API walkthrough

Reviewed 25 November 2026. Current scope: shared classroom inventory. No app-user login or record ownership checks are implemented.

## What happens after Save food

1. `public/app.js` listens for form submission and prevents a full page reload.
2. It validates name, quantity, type, unit and location, then builds a JavaScript object.
3. `JSON.stringify` turns that object into JSON. `fetch` sends POST for a new record or PUT with its `_id` for editing.
4. `netlify/functions/fridge-item.js` exposes the route `/api/fridge-item` and delegates to `server/handlers.js`.
5. The handler parses JSON, allowlists five editable fields, and validates a Mongoose document. A browser check alone is insufficient because clients can call the API directly.
6. `server/database.js` connects to MongoDB using the server-side `MONGODB_URI`. `model.create(fields)` creates a record in `fridge_items` and returns it with HTTP 201.
7. The browser receives the POST response. The current implementation then makes a second GET request through `loadItems()`; it does not just insert the POST response into the page.
8. GET returns an array. `render()` converts each record into a food card using DOM templates and `textContent`.

If saving succeeds but GET fails, the page says the food was saved but could not be reloaded. If the save response is uncertain, it preserves input and asks the user to refresh before retrying. This discourages duplicates but is not a server-side idempotency guarantee.

## Routes

Base URL: https://luminous-cranachan-8f76b2.netlify.app

| Method | Path | Meaning |
|---|---|---|
| GET | /api/fridge-items | Read inventory |
| GET | /api/fridge-items?food_type=Puree&location=Fridge | Read matching records |
| POST | /api/fridge-item | Add a food |
| PUT | /api/fridge-item?id=RECORD_ID | Update all five editable fields |
| DELETE | /api/fridge-item?id=RECORD_ID | Delete a food |

POST and PUT use `Content-Type: application/json` and a body such as:

```json
{"name":"Apple purée","quantity":2,"food_type":"Puree","unit":"jar","location":"Fridge"}
```

Use the actual `_id` returned by POST or GET for PUT and DELETE. Do not use a name or a list index as an ID. The backend supports filters, while the current UI loads the list once and applies its category/location filters locally.

The latest public GET check returned 503. This guide describes the implemented contract; it is not a claim of successful public cloud CRUD.

## Where to inspect the API

- Browser: open `/api/fridge-items` for GET. An address-bar visit does not send a JSON POST.
- Chrome DevTools: Network → Fetch/XHR → Save food → inspect POST Request Payload, Status and Response, followed by the GET response.
- Bruno: open the supplied `bruno` collection, set its base URL to the local or public host, and send each request. Run mutation checks only with disposable sample foods.
- Netlify: project → Cloud compute / Functions → select `fridge-item` or `fridge-items` → inspect invocation logs.
- MongoDB Compass or Atlas Data Explorer: inspect `fridge_items` in the database named by the configured connection string, matching the same `_id`.

## Identity and permissions

Database credentials authenticate the backend to MongoDB. They do not identify a website visitor. All current visitors access the same inventory; the API has no authentication or ownership checks.

Private per-user inventory requires authentication plus backend authorization. A verified session supplies a user ID; the server assigns an owner ID to new records and scopes every read, update and delete to that owner. A client-supplied owner ID or a localStorage identifier is not proof of identity. Account authentication can use passwords or passwordless methods. Do not build a plain-text password database.

## Teacher source and changes

The uploaded `Resume-Builder-CRUD-master.zip` uses JavaScript ES modules, Netlify Functions, Mongoose, MongoDB, `public`, `server`, and `netlify/functions`. Its `resume-item.js` already handles POST, PUT and DELETE; its separate list function handles GET.

This project adapts resume entries into food records. Later changes include extracting `handlers.js`, allowlisting fields, validating IDs and quantities, extending two fields to five, supporting filters, adding mobile views, handling timeouts and preserving failed input. These extensions should be credited as project adaptation and AI-assisted implementation, not presented as unchanged teacher code.

## What Mongoose does

Mongoose runs in the JavaScript backend. It uses the MongoDB driver to connect to MongoDB, defines schema rules, validates documents, and exposes methods such as `create`, `find`, `findByIdAndUpdate` and `findByIdAndDelete`. It does not connect a browser directly to MongoDB and does not provide visitor login automatically.

## Diagnostic improvement in this revision

Server failures now log only an operation and a bounded error category: DATABASE_NOT_CONFIGURED, DATABASE_AUTHENTICATION_FAILED, DATABASE_CONNECTION_FAILED or DATABASE_OPERATION_FAILED. Raw errors, URIs and food data are not logged. These categories narrow investigation; they do not establish the cause of the currently deployed 503. This revision must be deployed before its logs are available online.

## Resources and classroom inspiration

- Teacher CRUD repository: https://github.com/ixd-system-design/Resume-Builder-CRUD
- Teacher image-upload extension: https://github.com/ixd-system-design/Resume-Builder-BLOB
- Teacher-posted File Uploads Code Walkthrough: https://www.youtube.com/watch?v=4BGA-nz9Xwk
- Teacher-posted Blob Storage System Design Considerations: https://youtu.be/hgNXLVh_dss
- Recorded class notes, 19 Nov.: https://notes.granola.ai/d/c85ae7d4-7604-48b4-8ce4-4f6bfa4252c8
- Mongoose introduction: https://mongoosejs.com/docs/index.html
- Mongoose connections: https://mongoosejs.com/docs/connections.html
- Netlify Functions: https://docs.netlify.com/build/functions/overview/

The class notes describe using Bruno to distinguish an API-fetch problem from a rendering problem, and separating file uploads into Blob storage with metadata in MongoDB. The current app implements text inventory CRUD, not the optional Canvas/Blob/FormData upload pipeline. Video links come from the supplied classroom posts; no claim is made that their full contents were transcribed here.

## Sharing a learning result

Use one disposable food to show Network POST → 201 → GET → food card → matching MongoDB document. Explain one lesson: a successful write and a successful list refresh are separate requests. Include the classroom source, the change you made, and the result actually observed. Do not post connection strings, passwords or personal food records.
