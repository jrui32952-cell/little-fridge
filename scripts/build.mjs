import { mkdir, copyFile } from 'node:fs/promises';
await mkdir('public/vendor', { recursive: true });
await copyFile('node_modules/@auth0/auth0-spa-js/dist/auth0-spa-js.production.js', 'public/vendor/auth0-spa-js.js');
await copyFile('node_modules/@auth0/auth0-spa-js/LICENSE', 'public/vendor/AUTH0-LICENSE');

await copyFile('node_modules/zxing-wasm/dist/iife/reader/index.js', 'public/vendor/zxing-wasm-reader.js');
await copyFile('node_modules/zxing-wasm/dist/reader/zxing_reader.wasm', 'public/vendor/zxing_reader.wasm');
await copyFile('node_modules/zxing-wasm/LICENSE', 'public/vendor/ZXING-WASM-LICENSE');
