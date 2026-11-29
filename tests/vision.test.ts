import assert from 'node:assert/strict';
import test from 'node:test';
import { VISION_DEFAULTS } from '../src/config';
import { ObjectTracker } from '../src/vision/objects';
import { GestureTracker } from '../src/vision/gestures';
import { normalizedBox } from '../src/vision/models';
import { subjectMask } from '../src/vision/subject';
import { chooseDueTask, VisionScheduler } from '../src/vision/scheduler';
import { TASK_NAMES, type VisionConfig, type TaskName } from '../src/vision/types';
const config: VisionConfig = VISION_DEFAULTS;
const settle = async () => { await Promise.resolve(); await Promise.resolve(); };

test('vision tracking, dwell, subject selection, fairness and lifecycle', async () => {
  assert.deepEqual(normalizedBox({ originX: -10, originY: 80, width: 20, height: 40 }, 100, 100), { x: 0, y: .8, width: .1, height: .19999999999999996 });
  const last = Object.fromEntries(TASK_NAMES.map(name => [name, -Infinity])) as Record<TaskName, number>;
  const enabled = Object.fromEntries(TASK_NAMES.map(name => [name, true])) as Record<TaskName, boolean>;
  const counts = Object.fromEntries(TASK_NAMES.map(name => [name, 0])) as Record<TaskName, number>;
  for (let frame = 0; frame < 180; frame++) {
    const now = frame * 1000 / 30, task = chooseDueTask(now, last, config.rates, enabled);
    if (task) { counts[task]++; last[task] = now; }
  }
  for (const name of TASK_NAMES) assert.ok(counts[name] >= 15, `${name} must not starve`);
  enabled.objects = false; last.objects = -Infinity;
  assert.notEqual(chooseDueTask(6000, last, config.rates, enabled), 'objects');

  const tracker = new ObjectTracker(config), box = { x: .1, y: .2, width: .2, height: .3 };
  tracker.update([{ box, label: 'cup', score: .9 }, { box: { ...box, x: .6 }, label: 'cup', score: .8 }], 0);
  const ids = tracker.items.map(item => item.id);
  tracker.update([{ box: { ...box, x: .11 }, label: 'cup', score: .9 }, { box: { ...box, x: .59 }, label: 'cup', score: .8 }], 100);
  assert.deepEqual(tracker.items.map(item => item.id).sort(), ids.sort());
  tracker.advance(100 + config.objectHoldMs); assert.equal(tracker.items[0].opacity, 1);
  tracker.advance(100 + config.objectHoldMs + config.objectFadeMs / 2); assert.equal(tracker.items[0].opacity, .25);
  tracker.advance(100 + config.objectHoldMs + config.objectFadeMs); assert.equal(tracker.items.length, 0);

  const gesture = new GestureTracker(config), hand = [{ name: 'Victory', score: .9, wrist: { x: .5, y: .5 } }];
  assert.deepEqual(gesture.update(hand, null, 0), []);
  assert.deepEqual(gesture.update(hand, null, 100), []);
  assert.deepEqual(gesture.update(hand, null, 200), []);
  assert.deepEqual(gesture.update(hand, null, 300), ['nextMode']);
  assert.deepEqual(gesture.update(hand, null, 400), []);
  assert.deepEqual(gesture.update(hand, null, 1800), [], 'old held result cannot satisfy continuous dwell');
  for (const time of [1900, 2000]) assert.deepEqual(gesture.update(hand, null, time), []);
  assert.deepEqual(gesture.update(hand, null, 2100), ['nextMode']);
  const palm = [{ ...hand[0], name: 'Open_Palm' }];
  for (const time of [2200, 2300, 2400, 2500]) gesture.update(palm, null, time);
  assert.equal(gesture.pixelate, true); gesture.advance(2801); assert.equal(gesture.pixelate, false);
  const mask = Float32Array.from([1, 1, 0, 1, 1, 1, 0, 0]);
  assert.deepEqual([...subjectMask(mask, 4, 2, 4, 2, .5, { x: .75, y: 0, width: .2, height: .2 })], [0, 0, 0, 1, 0, 0, 0, 0]);
  assert.deepEqual([...subjectMask(mask, 4, 2, 4, 2, .5, null)], [1, 1, 0, 0, 1, 1, 0, 0]);

  const originalWorker = globalThis.Worker, originalBitmap = globalThis.createImageBitmap;
  const originalLocation = Object.getOwnPropertyDescriptor(globalThis, 'location');
  let worker: FakeWorker;
  class FakeWorker {
    onmessage: ((event: { data: any }) => void) | null = null;
    onerror: unknown;
    frames: any[] = [];
    constructor() { worker = this; }
    postMessage(message: any): void {
      if (message.type === 'init') queueMicrotask(() => this.onmessage?.({ data: { type: 'ready', delegates: Object.fromEntries(TASK_NAMES.map(name => [name, 'GPU'])), fallbackReasons: {} } }));
      else if (message.type === 'frame') this.frames.push(message);
    }
    terminate(): void {}
    respond(message: any): void { this.onmessage?.({ data: message }); }
  }
  Object.defineProperty(globalThis, 'location', { value: { href: 'http://localhost/' }, configurable: true });
  globalThis.Worker = FakeWorker as unknown as typeof Worker;
  const video = { currentTime: 0, readyState: 4, videoWidth: 640, videoHeight: 360 } as HTMLVideoElement;
  const scheduler = new VisionScheduler(config, 'worker');
  let captures = 0, closes = 0, resolveCapture!: (bitmap: ImageBitmap) => void;
  globalThis.createImageBitmap = (() => { captures++; return new Promise(resolve => { resolveCapture = resolve; }); }) as typeof createImageBitmap;
  const bitmap = () => ({ width: 640, height: 360, close: () => { closes++; } }) as ImageBitmap;
  try {
    await scheduler.init();
    scheduler.tick(video, 100, 1); scheduler.tick(video, 130, 2);
    assert.equal(captures, 1, 'busy guard precedes bitmap capture');
    scheduler.reset(); resolveCapture(bitmap()); await settle(); assert.equal(closes, 1);
    scheduler.tick(video, 160, 3); assert.equal(captures, 2, 'reset during capture must release old lock');
    resolveCapture(bitmap()); await settle();
    const first = worker!.frames[0]; assert.ok(first);
    scheduler.reset(); worker!.respond({ type: 'frameError', requestId: first.requestId, epoch: first.epoch, error: 'stale' });
    scheduler.tick(video, 200, 4); assert.equal(captures, 3, 'stale error must release transferred lock');
    resolveCapture(bitmap()); await settle();
    const second = worker!.frames[1]; scheduler.setEnabled(second.task, false); scheduler.setEnabled(second.task, true);
    worker!.respond({ type: 'result', requestId: second.requestId, epoch: second.epoch, output: { task: 'segmenter', mask, width: 4, height: 2 }, modelMs: 2 });
    assert.equal(scheduler.snapshot.mask, null, 'OFF→ON invalidates old effect');
    scheduler.tick(video, 250, 4); assert.equal(captures, 3, 'duplicate video frame is never inferred twice');
    scheduler.tick(video, 280, 5); resolveCapture(bitmap()); await settle();
    const third = worker!.frames[2];
    worker!.respond({ type: 'result', requestId: third.requestId, epoch: third.epoch, output: { task: third.task, ...(third.task === 'segmenter' ? { mask, width: 4, height: 2 } : third.task === 'gestures' ? { hands: [] } : { detections: [] }) }, modelMs: 2 });
    scheduler.markDisplayed(performance.now() + 20);
    const latency = scheduler.status[third.task as TaskName].latencyP50;
    scheduler.markDisplayed(performance.now() + 100); assert.equal(scheduler.status[third.task as TaskName].latencyP50, latency, 'only first render counts');
    const cancelledSwitch = assert.rejects(scheduler.switchPath('direct'), /cancelled/);
    await scheduler.close(); await cancelledSwitch;
    assert.equal(scheduler.path, 'worker', 'shutdown during switch never initializes a new route');
  } finally {
    await scheduler.close(); globalThis.Worker = originalWorker; globalThis.createImageBitmap = originalBitmap;
    if (originalLocation) Object.defineProperty(globalThis, 'location', originalLocation); else delete (globalThis as any).location;
  }
});
