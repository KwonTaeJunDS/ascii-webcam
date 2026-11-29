import { PERF } from '../config';
export class AutoDegrade {
  stage = 0;
  private samples: { at: number; dt: number }[] = [];
  private changedAt = 0;
  update(now: number, dt: number, enabled: boolean): boolean {
    if (!enabled) { const changed = this.stage !== 0; this.stage = 0; this.reset(now); return changed; }
    this.samples.push({ at: now, dt });
    while (this.samples[0]?.at < now - PERF.restoreMs) this.samples.shift();
    const low = this.samples.filter(s => s.at >= now - PERF.degradeMs);
    const average = (values: typeof low) => 1000 * values.length / values.reduce((sum,s) => sum+s.dt,0);
    if (now - this.changedAt >= PERF.degradeMs && low.length && now - (low[0].at - low[0].dt) >= PERF.degradeMs && average(low) < PERF.lowFps && this.stage < PERF.maxStage) {
      this.stage++; this.changedAt = now; this.samples = []; return true;
    }
    if (this.stage > 0 && now - this.changedAt >= PERF.restoreMs && this.samples.length && now - (this.samples[0].at - this.samples[0].dt) >= PERF.restoreMs && average(this.samples) >= PERF.highFps) {
      this.stage--; this.changedAt = now; this.samples = []; return true;
    }
    return false;
  }
  reset(now:number):void { this.samples=[];this.changedAt=now; }
}
