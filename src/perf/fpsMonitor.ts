import { PERF } from '../config';
export class FpsMonitor {
  private intervals: number[] = [];
  private last = 0;
  fps = 0;
  frameMs = 0;
  frame(now: number): number {
    const dt = this.last ? now - this.last : 1000 / 30;
    this.last = now;
    this.intervals.push(dt);
    if (this.intervals.length > PERF.fpsWindow) this.intervals.shift();
    this.frameMs = this.intervals.reduce((a,b) => a+b,0) / this.intervals.length;
    this.fps = 1000 / this.frameMs;
    return dt;
  }
  reset():void { this.last=0;this.intervals=[]; }
}
