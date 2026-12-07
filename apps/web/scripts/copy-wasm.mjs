// Copies the zxing barcode-reader WASM into /public so the scanner never loads code from a CDN.
import { copyFileSync, mkdirSync } from "node:fs";
mkdirSync("public/vendor", { recursive: true });
copyFileSync("node_modules/zxing-wasm/dist/reader/zxing_reader.wasm", "public/vendor/zxing_reader.wasm");
console.log("copied zxing_reader.wasm → public/vendor/");
