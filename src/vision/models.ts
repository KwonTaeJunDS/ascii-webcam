import { FilesetResolver, ImageSegmenter, ObjectDetector, GestureRecognizer, FaceDetector } from '@mediapipe/tasks-vision';
import type { Detection, ImageSource } from '@mediapipe/tasks-vision';
import { TASK_NAMES } from './types';
import type { Box, Delegate, ProgressCallback, RawDetection, TaskName, TaskOutput, VisionConfig } from './types';

export function normalizedBox(box: { originX: number; originY: number; width: number; height: number }, width: number, height: number): Box {
  const x = Math.max(0, Math.min(1, box.originX / width)), y = Math.max(0, Math.min(1, box.originY / height));
  const right = Math.max(0, Math.min(1, (box.originX + box.width) / width)), bottom = Math.max(0, Math.min(1, (box.originY + box.height) / height));
  return { x, y, width: Math.max(0, right - x), height: Math.max(0, bottom - y) };
}
function detections(result: Detection[], width: number, height: number): RawDetection[] {
  return result.flatMap(item => item.boundingBox ? [{ box: normalizedBox(item.boundingBox, width, height),
    score: item.categories[0]?.score ?? 0, label: item.categories[0]?.categoryName ?? '' }] : []);
}
export class VisionModels {
  private segmenter: ImageSegmenter | null = null;
  private objects: ObjectDetector | null = null;
  private gestures: GestureRecognizer | null = null;
  private face: FaceDetector | null = null;
  private disposed = false;
  private foreground = -1;
  delegates = {} as Record<TaskName, Delegate>;
  fallbackReasons = {} as Record<TaskName, string>;
  constructor(private config: VisionConfig) {}
  async init(progress?: ProgressCallback): Promise<void> {
    const files = await FilesetResolver.forVisionTasks(this.config.wasmPath);
    for (const [index, task] of TASK_NAMES.entries()) {
      if (this.disposed) throw new Error('Model initialization cancelled');
      const create = async (delegate: Delegate) => {
        const baseOptions = { modelAssetPath: this.config.models[task], delegate };
        switch (task) {
          case 'segmenter': {
            this.segmenter = await ImageSegmenter.createFromOptions(files, { baseOptions, runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false });
            const labels = this.segmenter.getLabels();
            this.foreground = labels.findIndex(label => /^(person|foreground|selfie|human)$/i.test(label.trim()));
            if (this.foreground < 0) { this.segmenter.close(); throw new Error(`Foreground label missing in model metadata: ${labels.join(', ')}`); }
            break;
          }
          case 'objects': this.objects = await ObjectDetector.createFromOptions(files, { baseOptions, runningMode: 'VIDEO', categoryAllowlist: ['cup', 'cell phone', 'book'], scoreThreshold: .3, maxResults: 5 }); break;
          case 'gestures': this.gestures = await GestureRecognizer.createFromOptions(files, { baseOptions, runningMode: 'VIDEO', numHands: 2 }); break;
          case 'face': this.face = await FaceDetector.createFromOptions(files, { baseOptions, runningMode: 'VIDEO', minDetectionConfidence: this.config.faceScore }); break;
        }
        if (this.disposed) { this.close(); throw new Error('Model initialization cancelled'); }
      };
      try { await create('GPU'); this.delegates[task] = 'GPU'; this.fallbackReasons[task] = ''; }
      catch (error) {
        if (this.disposed) throw error;
        this.fallbackReasons[task] = error instanceof Error ? error.message : String(error);
        try { await create('CPU'); this.delegates[task] = 'CPU'; }
        catch (cpuError) { this.close(); throw new Error(`${this.config.models[task]}: GPU ${this.fallbackReasons[task]}; CPU ${String(cpuError)}`); }
      }
      progress?.(index + 1, TASK_NAMES.length, task, this.delegates[task]);
    }
  }
  run(task: TaskName, source: ImageSource, timestamp: number, width: number, height: number): TaskOutput {
    switch (task) {
      case 'segmenter': {
        let output: TaskOutput | undefined;
        this.segmenter!.segmentForVideo(source, timestamp, result => {
          try {
            const mask = result.confidenceMasks?.[this.foreground];
            if (!mask) throw new Error(`Missing foreground mask channel ${this.foreground}`);
            output = { task, mask: mask.getAsFloat32Array().slice(), width: mask.width, height: mask.height };
          } finally { result.close(); }
        });
        if (!output) throw new Error('Segmenter returned no mask');
        return output;
      }
      case 'objects': return { task, detections: detections(this.objects!.detectForVideo(source, timestamp).detections, width, height) };
      case 'face': return { task, detections: detections(this.face!.detectForVideo(source, timestamp).detections, width, height) };
      case 'gestures': {
        const result = this.gestures!.recognizeForVideo(source, timestamp);
        return { task, hands: result.gestures.flatMap((categories, index) => {
          const wrist = result.landmarks[index]?.[0], category = categories[0];
          return wrist && category ? [{ name: category.categoryName, score: category.score, wrist: { x: wrist.x, y: wrist.y } }] : [];
        }) };
      }
    }
  }
  close(): void {
    this.disposed = true;
    this.segmenter?.close(); this.segmenter = null;
    this.objects?.close(); this.objects = null;
    this.gestures?.close(); this.gestures = null;
    this.face?.close(); this.face = null;
  }
}
