# Classroom scanner integration

Source: https://github.com/ixd-system-design/barcode/blob/68131072d32f1fb2eff11f4b46b41d56070c5902/src/main.js

P3 now uses the classroom dependency barcode-detector 3.2.2 (ponyfill), its default BarcodeDetector, direct detect(video), rear-camera preference, HAVE_ENOUGH_DATA readiness, requestAnimationFrame scheduling and successful-frame capture before stopping tracks.

Adaptations: retain P3 pastel UI, explicit Find product/review before saving, product barcode filtering, navigation/permission cleanup and timeout feedback. Uploaded barcode photos use the same detector locally; this upload entry is a P3 extension, not a feature present in the classroom source. Food-label AI extraction is separate and unchanged.

The matching zxing-wasm 3.1.3 module and WASM are bundled locally, rather than fetched from the classroom CDN. Build copies the MIT notices for barcode-detector and zxing-wasm.

Verification: real decoder tests include generated UPC-A rotations, UPC-E 06746403 expanded to 0067000004643, EAN-8/EAN-13 and QR rejection. Lifecycle tests cover cancellation, late permission, timeouts and UI fill without saving. Generated fixtures do not establish physical-camera success. The user's phone screenshot establishes the teacher demo decoded that physical UPC-E; Open Food Facts returned product not found.
