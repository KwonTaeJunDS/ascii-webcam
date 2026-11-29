import type { Box, RawDetection, TrackedObject, ObjectLabel, VisionConfig } from './types';
export function iou(a: Box, b: Box): number {
  const area = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  return area / Math.max(1e-9, a.width * a.height + b.width * b.height - area);
}
export function smoothBox(a: Box, b: Box, alpha: number): Box {
  return { x: a.x + (b.x - a.x) * alpha, y: a.y + (b.y - a.y) * alpha,
    width: a.width + (b.width - a.width) * alpha, height: a.height + (b.height - a.height) * alpha };
}
export class ObjectTracker {
  items: TrackedObject[] = [];
  private nextId = 1;
  constructor(private config: VisionConfig) {}
  update(detections: RawDetection[], now: number): void {
    const matched = new Set<number>();
    for (const detection of detections) {
      if (!['cup', 'cell phone', 'book'].includes(detection.label) || detection.score < this.config.objectScore) continue;
      const candidate = this.items.filter(item => item.label === detection.label && !matched.has(item.id))
        .sort((a, b) => iou(b.box, detection.box) - iou(a.box, detection.box))[0];
      if (candidate && iou(candidate.box, detection.box) >= this.config.objectIou) {
        candidate.box = smoothBox(candidate.box, detection.box, this.config.objectSmooth);
        candidate.score = detection.score; candidate.lastSeen = now; candidate.opacity = 1;
        matched.add(candidate.id);
      } else {
        const item: TrackedObject = { id: this.nextId++, label: detection.label as ObjectLabel,
          box: detection.box, score: detection.score, opacity: 1, createdAt: now, lastSeen: now };
        this.items.push(item); matched.add(item.id);
      }
    }
    this.advance(now);
  }
  advance(now: number): void {
    for (const item of this.items) {
      const t = Math.max(0, Math.min(1, (now - item.lastSeen - this.config.objectHoldMs) / this.config.objectFadeMs));
      item.opacity = (1 - t) ** 2;
    }
    this.items = this.items.filter(item => item.opacity > 0).sort((a, b) => b.lastSeen - a.lastSeen || b.opacity - a.opacity).slice(0, 5);
  }
  reset(): void { this.items = []; }
}
