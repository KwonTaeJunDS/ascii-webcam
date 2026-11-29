import { MODES, TIMING } from './config';
export class AppState {
  started = false;
  mode = 0;
  camera = false;
  mirror = true;
  particles = true;
  reverse = false;
  debug = false;
  help = false;
  keyPixelate = false;
  pixelScale = 1;
  private pixelTarget = 1;
  private pixelStart = 0;
  private pixelFrom = 1;
  glitchUntil = 0;
  cooldownUntil = 0;
  transition: { start: number; mode: number; camera: boolean; cut: boolean } | null = null;
  change(now: number, mode = this.mode, camera = this.camera): boolean {
    if (now < this.cooldownUntil || (mode === this.mode && camera === this.camera)) return false;
    this.transition = { start: now, mode, camera, cut: false };
    this.cooldownUntil = now + TIMING.transition + TIMING.cooldown;
    return true;
  }
  burst(now: number): boolean {
    if (now < this.cooldownUntil) return false;
    this.glitchUntil = now + TIMING.burst;
    this.cooldownUntil = this.glitchUntil + TIMING.cooldown;
    return true;
  }
  update(now: number, _dt: number, palm: boolean): number {
    let glitch = Math.max(0, (this.glitchUntil - now) / TIMING.burst);
    if (this.transition) {
      const age = now - this.transition.start;
      if (age >= TIMING.cut && !this.transition.cut) { this.mode = this.transition.mode; this.camera = this.transition.camera; this.transition.cut = true; }
      glitch = Math.max(glitch, age < TIMING.cut ? age / TIMING.cut : 1 - (age - TIMING.cut) / TIMING.cut);
      if (age >= TIMING.transition) this.transition = null;
    }
    const target = palm || this.keyPixelate ? 4 : 1;
    if (target !== this.pixelTarget) { this.pixelFrom = this.pixelScale; this.pixelStart = now; this.pixelTarget = target; }
    const duration = target === 4 ? TIMING.pixelIn : TIMING.pixelOut;
    const t = Math.min(1, (now - this.pixelStart) / duration);
    const eased = target === 4 ? t * t : 1 - (1 - t) ** 2;
    this.pixelScale = this.pixelFrom + (target - this.pixelFrom) * eased;
    return Math.max(0, glitch);
  }
  get modeName(): string { return MODES[this.mode]; }
}
