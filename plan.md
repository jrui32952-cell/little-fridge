# Project 2 scope and implementation

## Goal
Help a caregiver see what baby food is already at home and update its quantity before shopping.

## In scope
Manual name and quantity entry; persistent shared inventory; read, update and delete; form and API validation; explicit loading, empty and failure feedback.

## Out of scope
Third-party APIs, barcode scanning, login, personalised storage, expiry recommendations, medical or feeding advice, automatic baby-food classification.

## Data flow
HTML form → browser validation → POST/PUT Netlify Function → Mongoose validation → MongoDB `fridge_items` → GET → textContent-based rendering. DELETE uses a confirmation dialog before calling the item endpoint.

## Implementation status
Application source and isolated handler tests are complete. Real Atlas integration, successful browser end-to-end testing, Bruno execution, deployment and user testing remain unverified. See docs/TEST-RECORD.md.
