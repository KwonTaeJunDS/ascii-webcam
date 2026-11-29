import { TASK_NAMES } from './types';
import type { Delegate, GestureAction, InferencePath, ProgressCallback, TaskName, TaskOutput, TaskStatus, VisionConfig, VisionSnapshot } from './types';
import { VisionModels } from './models';
import { ObjectTracker, smoothBox } from './objects';
import { GestureTracker } from './gestures';
import { subjectMask } from './subject';
// The URL is browser-only; pure scheduler/lifecycle checks also run in Node.
const workerEntryUrl = typeof window !== 'undefined'
  ? import.meta.glob<string>('./worker.ts', { eager: true, query: '?worker&url', import: 'default' })['./worker.ts']
  : '';

export function chooseDueTask(now: number, last: Record<TaskName, number>, rates: Record<TaskName, number>, enabled: Record<TaskName, boolean>): TaskName | null {
  let chosen: TaskName | null = null, oldest = -Infinity;
  for (const name of TASK_NAMES) {
    if (!enabled[name] || rates[name] <= 0) continue;
    const overdue = now - last[name] - 1000 / rates[name];
    if (overdue >= 0 && overdue > oldest) { chosen = name; oldest = overdue; }
  }
  return chosen;
}
function percentile(samples: number[], p: number): number {
  if (!samples.length) return 0;
  const sorted = [...samples].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))];
}
const initialStatus = (): TaskStatus => ({ state: 'LOADING', delegate: null, fallbackReason: '', error: '', modelMs: 0, captureMs: 0, roundtripMs: 0,
  arrivalMs: 0, ageMs: 0, resultHz: 0, count: 0, modelP50: 0, modelP95: 0, latencyP50: 0, latencyP95: 0, arrivalP95: 0, resultLatencyP50: 0, resultLatencyP95: 0 });
const record = <T>(value: () => T): Record<TaskName, T> => Object.fromEntries(TASK_NAMES.map(name => [name, value()])) as Record<TaskName, T>;
const smoothstep = (a: number, b: number, x: number): number => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class VisionScheduler {
  readonly config: VisionConfig;
  path: InferencePath;
  status = record(initialStatus);
  snapshot: VisionSnapshot;
  private models: VisionModels | null = null;
  private worker: Worker | null = null;
  private workerBootstrapUrl: string | null = null;
  private enabled = record(() => true);
  private versions = record(() => 0);
  private last = record(() => -Infinity);
  private arrived = record(() => 0);
  private samples = record(() => ({ model: [] as number[], latency: [] as number[], resultLatency: [] as number[], arrival: [] as number[] }));
  private pendingDisplay = record(() => null as number | null);
  private objects: ObjectTracker;
  private gestures: GestureTracker;
  private events: GestureAction[] = [];
  private epoch = 0;
  private busy = false;
  private ready = false;
  private lastFrame: number | string = '';
  private frameId = 0;
  private lastFace = performance.now();
  private lastAdvance = performance.now();
  private requestId = 0;
  private busyOwner = 0;
  private pending: { task: TaskName; epoch: number; version: number; capturedAt: number; captureMs: number; sentAt: number; frameId: number; requestId: number } | null = null;
  private progress?: ProgressCallback;
  private cancelInit: ((error: Error) => void) | null = null;
  constructor(config: VisionConfig, path: InferencePath = 'direct') {
    this.config = structuredClone(config); this.path = path;
    this.objects = new ObjectTracker(this.config); this.gestures = new GestureTracker(this.config);
    this.snapshot = this.emptySnapshot();
  }
  private emptySnapshot(): VisionSnapshot {
    return { mask: null, objects: [], face: { box: null, proximity: 0, edge: 0, motion: 0, missingMs: 0, noise: 0, updatedAt: 0 },
      gesture: { name: null, score: 0, pixelate: false, updatedAt: 0 }, updatedAt: 0, frameId: 0, capturedAtMs: 0, resultAtMs: 0, generation: this.epoch };
  }
  async init(progress?: ProgressCallback): Promise<void> {
    const initEpoch = this.epoch;
    this.progress = progress; this.ready = false;
    if (this.path === 'direct') {
      this.models = new VisionModels(this.config);
      await this.models.init(progress);
      this.setDelegates(this.models.delegates, this.models.fallbackReasons);
    } else {
      const config = structuredClone(this.config);
      config.wasmPath = new URL(config.wasmPath, location.href).href;
      for (const task of TASK_NAMES) config.models[task] = new URL(config.models[task], location.href).href;
      await new Promise<void>((resolve, reject) => {
        this.cancelInit = reject;
        // Vite serves modules in dev and bundles an IIFE for production. Import that
        // entry from a CLASSIC worker, preserving MediaPipe's native importScripts
        // loader and its non-strict vendor globals. Queue init until import completes.
        const entry = new URL(workerEntryUrl, location.href).href;
        const bootstrap = `const waiting=[];self.onmessage=e=>waiting.push(e);import(${JSON.stringify(entry)}).then(()=>{for(const e of waiting)self.onmessage(e);}).catch(e=>self.postMessage({type:'initError',error:String(e)}));`;
        this.workerBootstrapUrl = URL.createObjectURL(new Blob([bootstrap], { type: 'text/javascript' }));
        const worker = this.worker = new Worker(this.workerBootstrapUrl);
        worker.onerror = event => {
          if (!this.ready) reject(new Error(event.message || 'Worker initialization failed'));
          else this.failPending(event.message || 'Worker crashed');
        };
        worker.onmessage = event => {
          const message = event.data;
          if (message.type === 'progress') progress?.(message.done, message.total, message.task, message.delegate);
          else if (message.type === 'ready') { this.setDelegates(message.delegates, message.fallbackReasons); resolve(); }
          else if (message.type === 'initError') reject(new Error(message.error));
          else if (message.type === 'frameError') {
            if (this.pending?.requestId !== message.requestId) return;
            if (message.epoch === this.epoch) this.failPending(message.error);
            else { this.pending = null; this.busy = false; }
          }
          else if (message.type === 'result') {
            const pending = this.pending;
            if (!pending || pending.requestId !== message.requestId) return;
            this.pending = null; this.busy = false;
            if (!pending || pending.epoch !== this.epoch || message.epoch !== this.epoch || !this.enabled[pending.task] || pending.version !== this.versions[pending.task]) return;
            this.accept(message.output, message.modelMs, pending.captureMs, performance.now() - pending.sentAt, pending.capturedAt, pending.frameId);
          }
        };
        worker.postMessage({ type: 'init', config });
      });
    }
    this.cancelInit = null;
    if (initEpoch !== this.epoch) throw new Error('Vision initialization cancelled');
    this.ready = true;
  }
  private setDelegates(delegates: Record<TaskName, Delegate>, reasons: Record<TaskName, string>): void {
    for (const task of TASK_NAMES) Object.assign(this.status[task], { delegate: delegates[task], fallbackReason: reasons[task] ?? '', state: this.enabled[task] ? 'RUN' : 'OFF', error: '' });
  }
  /** Call for fresh decoded camera frames; duplicate media times/frame IDs are rejected. */
  tick(video: HTMLVideoElement, now: number, freshFrameId?: number): void {
    this.advance(now);
    const key = freshFrameId ?? video.currentTime;
    if (!this.ready || this.busy || video.readyState < 2 || !video.videoWidth || key === this.lastFrame) return;
    this.lastFrame = key;
    const task = chooseDueTask(now, this.last, this.config.rates, this.enabled);
    if (!task) return;
    this.last[task] = now; const frameId = ++this.frameId;
    if (this.path === 'direct' && this.models) {
      try {
        const start = performance.now();
        const output = this.models.run(task, video, now, video.videoWidth, video.videoHeight);
        this.accept(output, performance.now() - start, 0, 0, now, frameId);
      } catch (error) { Object.assign(this.status[task], { state: 'ERROR', error: String(error) }); this.setEnabled(task, false); this.status[task].state = 'ERROR'; }
    } else {
      // Lock before asynchronous capture: in-flight 1, pending 0, never queue old input.
      this.busy = true;
      const epoch = this.epoch, version = this.versions[task], captureStart = performance.now(), requestId = ++this.requestId;
      this.busyOwner = requestId;
      void createImageBitmap(video).then(bitmap => {
        if (epoch !== this.epoch || !this.worker || !this.enabled[task] || version !== this.versions[task]) { bitmap.close(); if (this.busyOwner === requestId) this.busy = false; return; }
        const sentAt = performance.now();
        this.pending = { task, epoch, version, capturedAt: now, captureMs: sentAt - captureStart, sentAt, frameId, requestId };
        try { this.worker.postMessage({ type: 'frame', task, bitmap, epoch, requestId, timestamp: now, capturedAt: now, frameId }, [bitmap]); }
        catch (error) { bitmap.close(); this.failPending(String(error)); }
      }).catch(error => { if (this.busyOwner === requestId) this.busy = false; if (epoch === this.epoch) Object.assign(this.status[task], { state: 'ERROR', error: String(error) }); });
    }
  }
  private accept(output: TaskOutput, modelMs: number, captureMs: number, roundtripMs: number, capturedAt: number, frameId: number): void {
    const now = performance.now(), task = output.task;
    if (!this.enabled[task]) return;
    if (task === 'segmenter' && output.task === 'segmenter') {
      const data = subjectMask(output.mask, output.width, output.height, this.config.maskWidth, this.config.maskHeight, this.config.maskThreshold, this.snapshot.face.box);
      const previous = this.snapshot.mask?.data;
      if (previous?.length === data.length) for (let i = 0; i < data.length; i++) data[i] = previous[i] + (data[i] - previous[i]) * this.config.maskSmooth;
      this.snapshot.mask = { data, width: this.config.maskWidth, height: this.config.maskHeight, updatedAt: now };
    } else if (output.task === 'objects') this.objects.update(output.detections, now);
    else if (output.task === 'gestures') {
      this.events.push(...this.gestures.update(output.hands, this.snapshot.face.box, now));
      this.snapshot.gesture = { name: this.gestures.name, score: this.gestures.score, pixelate: this.gestures.pixelate, updatedAt: now };
    } else if (output.task === 'face') {
      const face = output.detections.filter(item => item.score >= this.config.faceScore).sort((a, b) => b.box.width * b.box.height - a.box.width * a.box.height)[0];
      const previous = this.snapshot.face.box;
      if (face) {
        this.lastFace = now;
        const box = previous ? smoothBox(previous, face.box, this.config.faceSmooth) : face.box;
        const area = box.width * box.height;
        this.snapshot.face.box = box;
        this.snapshot.face.motion = previous ? Math.min(1, Math.hypot(box.x - previous.x, box.y - previous.y) * 20) : 0;
        this.snapshot.face.proximity += (smoothstep(.04, .15, area) - this.snapshot.face.proximity) * this.config.faceSmooth;
        this.snapshot.face.edge += (smoothstep(.20, .30, area) - this.snapshot.face.edge) * this.config.faceSmooth;
      } else { this.snapshot.face.box = null; this.snapshot.face.proximity *= 1 - this.config.faceSmooth; this.snapshot.face.edge *= 1 - this.config.faceSmooth; }
      this.snapshot.face.updatedAt = now;
    }
    Object.assign(this.snapshot, { updatedAt: now, capturedAtMs: capturedAt, resultAtMs: now, frameId, generation: this.epoch });
    const arrival = this.arrived[task] ? now - this.arrived[task] : 0; this.arrived[task] = now;
    const sample = this.samples[task];
    sample.model.push(modelMs); sample.resultLatency.push(now - capturedAt); if (arrival) sample.arrival.push(arrival);
    this.pendingDisplay[task] = capturedAt;
    for (const values of Object.values(sample)) if (values.length > 120) values.shift();
    Object.assign(this.status[task], { state: modelMs > 50 ? 'SLOW' : 'RUN', modelMs, captureMs, roundtripMs, arrivalMs: arrival, ageMs: 0,
      resultHz: arrival ? 1000 / arrival : 0, count: this.status[task].count + 1,
      modelP50: percentile(sample.model, .5), modelP95: percentile(sample.model, .95), resultLatencyP50: percentile(sample.resultLatency, .5), resultLatencyP95: percentile(sample.resultLatency, .95), arrivalP95: percentile(sample.arrival, .95) });
    this.advance(now);
  }
  private advance(now: number): void {
    // rVFC/rAF callback timestamps can predate a result produced inside that callback.
    now = Math.max(now, this.lastAdvance);
    const elapsed = Math.max(0, now - this.lastAdvance); this.lastAdvance = now;
    this.objects.advance(now); this.snapshot.objects = this.objects.items;
    this.gestures.advance(now); this.snapshot.gesture.pixelate = this.gestures.pixelate;
    this.snapshot.face.missingMs = Math.max(0, now - this.lastFace);
    const noiseTarget = this.enabled.face && this.snapshot.face.missingMs >= this.config.faceMissingMs ? 1 : 0;
    this.snapshot.face.noise += Math.max(-elapsed / 500, Math.min(elapsed / 500, noiseTarget - this.snapshot.face.noise));
    for (const task of TASK_NAMES) this.status[task].ageMs = this.arrived[task] ? Math.max(0, now - this.arrived[task]) : 0;
  }
  private failPending(error: string): void {
    if (this.pending) { const task = this.pending.task; this.setEnabled(task, false); Object.assign(this.status[task], { state: 'ERROR', error }); }
    this.pending = null; this.busy = false;
  }
  setEnabled(task: TaskName, value: boolean): void {
    if (this.enabled[task] === value) return;
    this.enabled[task] = value; this.versions[task]++; this.status[task].state = value ? 'RUN' : 'OFF';
    if (!value) {
      this.pendingDisplay[task] = null;
      if (task === 'segmenter') this.snapshot.mask = null;
      if (task === 'objects') { this.objects.reset(); this.snapshot.objects = []; }
      if (task === 'gestures') { this.gestures.reset(); this.events = []; this.snapshot.gesture = { name: null, score: 0, pixelate: false, updatedAt: 0 }; }
      if (task === 'face') this.snapshot.face = { box: null, proximity: 0, edge: 0, motion: 0, missingMs: 0, noise: 0, updatedAt: 0 };
    } else this.last[task] = -Infinity;
  }
  setThresholds(objectScore: number, gestureScore: number): void { this.config.objectScore = objectScore; this.config.gestureScore = gestureScore; }
  setRates(rates: Record<TaskName, number>): void { this.config.rates = { ...rates }; }
  drainEvents(): GestureAction[] { return this.events.splice(0); }
  /** Call after rendering: camera callback→first render submit, not sensor→photon. */
  markDisplayed(now: number): void {
    this.advance(now);
    for (const task of TASK_NAMES) {
      const capturedAt = this.pendingDisplay[task];
      if (capturedAt === null) continue;
      this.pendingDisplay[task] = null;
      const samples = this.samples[task].latency; samples.push(Math.max(0, now - capturedAt)); if (samples.length > 120) samples.shift();
      this.status[task].latencyP50 = percentile(samples, .5); this.status[task].latencyP95 = percentile(samples, .95);
    }
  }
  reset(): void {
    this.epoch++; this.objects.reset(); this.gestures.reset(); this.events = []; this.lastFrame = ''; this.last = record(() => -Infinity);
    this.lastFace = this.lastAdvance = performance.now(); this.pendingDisplay = record(() => null); this.snapshot = this.emptySnapshot();
    // Keep a transferred worker frame locked until it replies; no second frame can overtake it.
  }
  async switchPath(path: InferencePath): Promise<void> {
    if (path === this.path && this.ready) return;
    const expectedEpoch = this.epoch + 1;
    await this.close();
    if (this.epoch !== expectedEpoch) throw new Error('Vision path switch cancelled');
    this.path = path; this.status = record(initialStatus); this.samples = record(() => ({ model: [], latency: [], resultLatency: [], arrival: [] })); this.arrived = record(() => 0);
    await this.init(this.progress);
  }
  async close(): Promise<void> {
    this.ready = false; this.cancelInit?.(new Error('Vision initialization cancelled')); this.cancelInit = null;
    this.reset(); this.models?.close(); this.models = null;
    const worker = this.worker; this.worker = null;
    if (worker) { worker.postMessage({ type: 'close' }); await new Promise(resolve => setTimeout(resolve, 50)); worker.terminate(); }
    if (this.workerBootstrapUrl) { URL.revokeObjectURL(this.workerBootstrapUrl); this.workerBootstrapUrl = null; }
    this.pending = null; this.busy = false;
  }
}
