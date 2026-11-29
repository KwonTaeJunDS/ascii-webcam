import { mkdir, readFile, writeFile, readdir, copyFile, rename } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const assets = [
  ['models/selfie_segmenter.tflite', 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite', 'tflite'],
  ['models/efficientdet_lite0.tflite', 'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite', 'tflite'],
  ['models/gesture_recognizer.task', 'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task', 'task'],
  ['models/blaze_face_short_range.tflite', 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite', 'tflite'],
  ['fonts/DotGothic16-Regular.ttf', 'https://raw.githubusercontent.com/google/fonts/main/ofl/dotgothic16/DotGothic16-Regular.ttf', 'font'],
  ['fonts/OFL.txt', 'https://raw.githubusercontent.com/google/fonts/main/ofl/dotgothic16/OFL.txt', 'ofl'],
  ['models/LICENSE.txt', 'https://raw.githubusercontent.com/google-ai-edge/mediapipe/master/LICENSE', 'apache'],
];
function validate(data, type, name) {
  const text = data.toString('utf8', 0, Math.min(data.length, 4000));
  if (type === 'tflite' && (data.length < 10000 || data.toString('ascii', 4, 8) !== 'TFL3')) throw new Error(`${name}: invalid TFLite`);
  if (type === 'task' && (data.length < 10000 || !data.includes(Buffer.from('PK\x03\x04')))) throw new Error(`${name}: invalid MediaPipe task archive`);
  if (type === 'font' && (data.length < 10000 || data.readUInt32BE(0) !== 0x00010000)) throw new Error(`${name}: invalid TrueType font`);
  if (type === 'ofl' && !text.includes('SIL OPEN FONT LICENSE')) throw new Error(`${name}: invalid OFL license`);
  if (type === 'apache' && !text.includes('Apache License')) throw new Error(`${name}: invalid Apache license`);
}
const manifest = { createdAt: new Date().toISOString(), tasksVisionVersion: '0.10.32', assets: [] };
for (const [relative, url, type] of assets) {
  const destination = path.join(root, 'public', relative);
  await mkdir(path.dirname(destination), { recursive: true });
  let data;
  try { data = await readFile(destination); validate(data, type, relative); }
  catch {
    const response = await fetch(url, { signal: AbortSignal.timeout(120000) });
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
    data = Buffer.from(await response.arrayBuffer()); validate(data, type, relative);
    await writeFile(destination + '.tmp', data); await rename(destination + '.tmp', destination);
  }
  manifest.assets.push({ file: relative, source: url, bytes: data.length, sha256: createHash('sha256').update(data).digest('hex'), license: type === 'font' || type === 'ofl' ? 'OFL-1.1' : 'Apache-2.0' });
  console.log(`${relative}: ${data.length} bytes verified`);
}
const packageRoot = path.join(root, 'node_modules/@mediapipe/tasks-vision');
const packageInfo = JSON.parse(await readFile(path.join(packageRoot, 'package.json'), 'utf8'));
if (packageInfo.version !== manifest.tasksVisionVersion) throw new Error(`Expected tasks-vision ${manifest.tasksVisionVersion}, found ${packageInfo.version}`);
const wasmDestination = path.join(root, 'public/mediapipe/wasm');
await mkdir(wasmDestination, { recursive: true });
for (const name of await readdir(path.join(packageRoot, 'wasm'))) {
  const source = path.join(packageRoot, 'wasm', name);
  const data = await readFile(source);
  if (name.endsWith('.wasm') && data.readUInt32LE(0) !== 0x6d736100) throw new Error(`${name}: invalid WebAssembly`);
  await copyFile(source, path.join(wasmDestination, name));
  manifest.assets.push({ file: `mediapipe/wasm/${name}`, source: `@mediapipe/tasks-vision@${packageInfo.version}/wasm/${name}`, bytes: data.length, sha256: createHash('sha256').update(data).digest('hex'), license: 'Apache-2.0' });
}
await copyFile(path.join(root, 'public/models/LICENSE.txt'), path.join(root, 'public/mediapipe/LICENSE.txt'));
await writeFile(path.join(root, 'public/assets-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log('Local model, font, WASM and license assets ready. Runtime requires no CDN.');
