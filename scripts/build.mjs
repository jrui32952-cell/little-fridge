import { mkdir, copyFile } from 'node:fs/promises';
await mkdir('public/vendor', { recursive: true });
await copyFile('node_modules/@auth0/auth0-spa-js/dist/auth0-spa-js.production.js', 'public/vendor/auth0-spa-js.js');
await copyFile('node_modules/@auth0/auth0-spa-js/LICENSE', 'public/vendor/AUTH0-LICENSE');

// Bundle the same barcode-detector ponyfill used by the classroom demo.
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import path from 'node:path';
const require=createRequire(import.meta.url);
const detectorRequire=createRequire(require.resolve('barcode-detector/ponyfill'));
await build({entryPoints:['scripts/scanner-engine.mjs'],bundle:true,format:'iife',globalName:'FridgeBarcode',outfile:'public/vendor/barcode-detector.js',minify:true,target:'es2022'});
await copyFile(detectorRequire.resolve('zxing-wasm/reader/zxing_reader.wasm'), 'public/vendor/zxing_reader.wasm');
await copyFile('node_modules/barcode-detector/LICENSE', 'public/vendor/BARCODE-DETECTOR-LICENSE');
await copyFile(path.resolve(path.dirname(detectorRequire.resolve('zxing-wasm/reader/zxing_reader.wasm')), '../../LICENSE'), 'public/vendor/ZXING-WASM-LICENSE');
