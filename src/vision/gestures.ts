import type { Box, GestureAction, RawHand, VisionConfig } from './types';
const ACTIONS: Record<string, GestureAction> = { Victory: 'nextMode', Thumb_Up: 'toggleCamera', Closed_Fist: 'glitch', Pointing_Up: 'reverseParticles' };
export class GestureTracker {
  name: string | null = null;
  score = 0;
  pixelate = false;
  private candidate: string | null = null;
  private since = 0;
  private lastPalm = -Infinity;
  private fired = new Map<string, number>();
  private latched: string | null = null;
  private lastSample = -Infinity;
  constructor(private config: VisionConfig) {}
  update(hands: RawHand[], face: Box | null, now: number): GestureAction[] {
    const center = face ? { x: face.x + face.width / 2, y: face.y + face.height / 2 } : { x: .5, y: .5 };
    const hand = [...hands].sort((a, b) => Math.hypot(a.wrist.x - center.x, a.wrist.y - center.y) - Math.hypot(b.wrist.x - center.x, b.wrist.y - center.y))[0];
    const name = hand && hand.score >= this.config.gestureScore && (hand.name === 'Open_Palm' || ACTIONS[hand.name]) ? hand.name : null;
    this.name = name; this.score = hand?.score ?? 0;
    if (name !== this.candidate || now - this.lastSample > this.config.gestureReleaseMs) { this.candidate = name; this.since = now; this.latched = null; }
    this.lastSample = now;
    const events: GestureAction[] = [];
    if (name && now - this.since >= this.config.gestureStableMs) {
      if (name === 'Open_Palm') { this.lastPalm = now; this.pixelate = true; }
      else if (this.latched !== name && now - (this.fired.get(name) ?? -Infinity) >= this.config.gestureCooldownMs) {
        events.push(ACTIONS[name]); this.fired.set(name, now); this.latched = name;
      }
    }
    this.advance(now);
    return events;
  }
  advance(now: number): void { if (now - this.lastPalm > this.config.gestureReleaseMs) this.pixelate = false; }
  reset(): void { this.candidate = null; this.name = null; this.score = 0; this.pixelate = false; this.lastPalm = -Infinity; this.lastSample = -Infinity; this.latched = null; this.fired.clear(); }
}
