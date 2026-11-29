import type { Box } from './types';
/** Area average, then select one connected foreground component. */
export function subjectMask(source: Float32Array, width: number, height: number, outWidth: number, outHeight: number, threshold: number, face: Box | null): Float32Array {
  const binary = new Uint8Array(outWidth * outHeight);
  for (let y = 0; y < outHeight; y++) for (let x = 0; x < outWidth; x++) {
    const left = x * width / outWidth, right = (x + 1) * width / outWidth;
    const top = y * height / outHeight, bottom = (y + 1) * height / outHeight;
    let sum = 0, weight = 0;
    for (let sy = Math.floor(top); sy < Math.ceil(bottom); sy++) for (let sx = Math.floor(left); sx < Math.ceil(right); sx++) {
      const w = (Math.min(right, sx + 1) - Math.max(left, sx)) * (Math.min(bottom, sy + 1) - Math.max(top, sy));
      sum += source[sy * width + sx] * w; weight += w;
    }
    binary[y * outWidth + x] = sum / weight >= threshold ? 1 : 0;
  }
  const labels = new Int32Array(binary.length), queue = new Int32Array(binary.length);
  let id = 0, largest = 0, largestSize = 0;
  for (let start = 0; start < binary.length; start++) {
    if (!binary[start] || labels[start]) continue;
    id++; let head = 0, tail = 1; queue[0] = start; labels[start] = id;
    while (head < tail) {
      const cell = queue[head++], x = cell % outWidth, y = Math.floor(cell / outWidth);
      for (const next of [x > 0 ? cell - 1 : -1, x + 1 < outWidth ? cell + 1 : -1, y > 0 ? cell - outWidth : -1, y + 1 < outHeight ? cell + outWidth : -1]) {
        if (next >= 0 && binary[next] && !labels[next]) { labels[next] = id; queue[tail++] = next; }
      }
    }
    if (tail > largestSize) { largestSize = tail; largest = id; }
  }
  let selected = largest;
  if (face) {
    const x = Math.max(0, Math.min(outWidth - 1, Math.floor((face.x + face.width / 2) * outWidth)));
    const y = Math.max(0, Math.min(outHeight - 1, Math.floor((face.y + face.height / 2) * outHeight)));
    selected = labels[y * outWidth + x] || largest;
  }
  return Float32Array.from(labels, value => selected > 0 && value === selected ? 1 : 0);
}
