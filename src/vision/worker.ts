/// <reference lib="webworker" />
import { VisionModels } from './models';
import type { TaskName, VisionConfig } from './types';
let models: VisionModels | null = null;
self.onmessage = async (event: MessageEvent) => {
  const message = event.data;
  if (message.type === 'init') {
    try {
      models = new VisionModels(message.config as VisionConfig);
      await models.init((done, total, task, delegate) => self.postMessage({ type: 'progress', done, total, task, delegate }));
      self.postMessage({ type: 'ready', delegates: models.delegates, fallbackReasons: models.fallbackReasons });
    } catch (error) { models?.close(); models = null; self.postMessage({ type: 'initError', error: String(error) }); }
  } else if (message.type === 'frame') {
    const bitmap: ImageBitmap = message.bitmap;
    try {
      if (!models) throw new Error('Worker models not initialized');
      const start = performance.now();
      const output = models.run(message.task as TaskName, bitmap, message.timestamp, bitmap.width, bitmap.height);
      const modelMs = performance.now() - start;
      const transfers = output.task === 'segmenter' ? [output.mask.buffer] : [];
      self.postMessage({ type: 'result', output, modelMs, epoch: message.epoch, requestId: message.requestId, capturedAt: message.capturedAt, frameId: message.frameId }, { transfer: transfers });
    } catch (error) { self.postMessage({ type: 'frameError', task: message.task, epoch: message.epoch, requestId: message.requestId, error: String(error) }); }
    finally { bitmap.close(); }
  } else if (message.type === 'close') { models?.close(); models = null; self.close(); }
};
