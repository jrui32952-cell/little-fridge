import { mkdir, copyFile } from 'node:fs/promises';
await mkdir('public/vendor', { recursive: true });
await copyFile('node_modules/@auth0/auth0-spa-js/dist/auth0-spa-js.production.js', 'public/vendor/auth0-spa-js.js');
await copyFile('node_modules/@auth0/auth0-spa-js/LICENSE', 'public/vendor/AUTH0-LICENSE');

await copyFile('node_modules/@zxing/browser/umd/zxing-browser.min.js', 'public/vendor/zxing-browser.min.js');
await copyFile('node_modules/@zxing/browser/LICENSE', 'public/vendor/ZXING-LICENSE');
