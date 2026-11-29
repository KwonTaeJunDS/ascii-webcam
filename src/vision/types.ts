export const TASK_NAMES = ['segmenter', 'objects', 'gestures', 'face'] as const;
export type TaskName = typeof TASK_NAMES[number];
export type InferencePath = 'direct' | 'worker';
export type Delegate = 'GPU' | 'CPU';
export interface Box { x: number; y: number; width: number; height: number }
export type ObjectLabel = 'cup' | 'cell phone' | 'book';
export interface TrackedObject { id: number; label: ObjectLabel; box: Box; score: number; opacity: number; createdAt: number; lastSeen: number }
export type GestureAction = 'nextMode' | 'toggleCamera' | 'glitch' | 'reverseParticles';
export interface VisionConfig {
  wasmPath: string;
  models: Record<TaskName, string>;
  rates: Record<TaskName, number>;
  maskWidth: number; maskHeight: number; maskSmooth: number; maskThreshold: number;
  objectSmooth: number; objectHoldMs: number; objectFadeMs: number; objectIou: number;
  objectScore: number; gestureScore: number; gestureStableMs: number; gestureCooldownMs: number; gestureReleaseMs: number;
  faceSmooth: number; faceMissingMs: number; faceScore: number;
}
export interface TaskStatus {
  state: 'LOADING' | 'RUN' | 'OFF' | 'SLOW' | 'ERROR'; delegate: Delegate | null;
  fallbackReason: string; error: string; modelMs: number; captureMs: number; roundtripMs: number;
  arrivalMs: number; ageMs: number; resultHz: number; count: number;
  modelP50: number; modelP95: number; latencyP50: number; latencyP95: number; arrivalP95: number;
  resultLatencyP50: number; resultLatencyP95: number;
}
export interface VisionSnapshot {
  mask: { data: Float32Array; width: number; height: number; updatedAt: number } | null;
  objects: TrackedObject[];
  face: { box: Box | null; proximity: number; edge: number; motion: number; missingMs: number; noise: number; updatedAt: number };
  gesture: { name: string | null; score: number; pixelate: boolean; updatedAt: number };
  updatedAt: number;
  frameId: number; capturedAtMs: number; resultAtMs: number; generation: number;
}
export interface RawDetection { box: Box; score: number; label: string }
export interface RawHand { name: string; score: number; wrist: { x: number; y: number } }
export type TaskOutput = { task: 'segmenter'; mask: Float32Array; width: number; height: number } |
  { task: 'objects' | 'face'; detections: RawDetection[] } |
  { task: 'gestures'; hands: RawHand[] };
export type ProgressCallback = (done: number, total: number, task: TaskName, delegate: Delegate) => void;
