/* eslint-disable no-console */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.join(currentDir, '..', 'node_modules', 'onnxruntime-web', 'dist');
const destDir = path.join(currentDir, '..', 'public', 'onnx');

const filesToCopy = [
  'ort.wasm.min.mjs',
  'ort-wasm-simd-threaded.wasm',
  'ort-wasm-simd-threaded.mjs',
  'ort-wasm-simd-threaded.jsep.wasm',
  'ort-wasm-simd-threaded.jsep.mjs',
];

if (!fs.existsSync(srcDir)) {
  console.warn('[copy-onnx-wasm] onnxruntime-web/dist not found, skipping copy.');
  process.exit(0);
}

fs.mkdirSync(destDir, { recursive: true });

filesToCopy.forEach((fileName) => {
  const src = path.join(srcDir, fileName);
  const dest = path.join(destDir, fileName);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dest);
  }
});

console.log('[copy-onnx-wasm] Copied ONNX Runtime Web WASM artifacts to public/onnx/');
