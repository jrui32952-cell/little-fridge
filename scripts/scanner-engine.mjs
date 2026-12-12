// Classroom library, bundled locally with its matching WASM version.
import { BarcodeDetector, setZXingModuleOverrides } from 'barcode-detector/ponyfill';
setZXingModuleOverrides({locateFile:path=>path.endsWith('.wasm')?'/vendor/zxing_reader.wasm':path});
export { BarcodeDetector };
