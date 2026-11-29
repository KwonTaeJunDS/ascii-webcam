export const OUTPUT = { width: 1920, height: 1080 } as const;
export const MODES = ['COLOR', 'MATRIX', 'BINARY', 'TERMINAL'] as const;
export const RAMP = ' .:-~=+*o0X%#@';
export const MATRIX = Array.from({ length: 56 }, (_, i) => String.fromCharCode(0xff66 + i)).join('') + '0123456789:.=*+-<>|';
export const FONT = { url: '/fonts/DotGothic16-Regular.ttf', family: 'DotGothic16', size: 16, tileWidth: 8, tileHeight: 16 };
export const TIMING = { transition: 300, cut: 150, burst: 400, cooldown: 400, pixelIn: 1500, pixelOut: 500, faceReturn: 500 };
export const PARTICLES = [
  { count: 150, size: 2, minSpeed: 20, maxSpeed: 40, alpha: .6, foreground: false },
  { count: 80, size: 3, minSpeed: 40, maxSpeed: 70, alpha: .8, foreground: false },
  { count: 30, size: 5, minSpeed: 80, maxSpeed: 140, alpha: 1, foreground: true },
] as const;
export const EFFECTS = { steamRate: 20, steamLife: 1.5, steamMinSpeed: 30, steamMaxSpeed: 60, wavePeriod: .8, waveSpeed: 300, waveRadius: 500, rainMinSpeed: 200, rainMaxSpeed: 400, rainLength: 6, rainDistance: 400 };
export const PERF = { fpsWindow: 60, lowFps: 24, highFps: 29, degradeMs: 3000, restoreMs: 10000, maxStage: 4 };
export const VISION_DEFAULTS = {
  wasmPath: '/mediapipe/wasm',
  models: { segmenter: '/models/selfie_segmenter.tflite', objects: '/models/efficientdet_lite0.tflite', gestures: '/models/gesture_recognizer.task', face: '/models/blaze_face_short_range.tflite' },
  rates: { segmenter: 8, objects: 4, gestures: 12, face: 6 },
  maskWidth: 120, maskHeight: 34, objectIou: .3,
  maskSmooth: .5, maskThreshold: .5, objectSmooth: .5, objectFadeMs: 500, objectHoldMs: 300,
  gestureStableMs: 300, gestureReleaseMs: 300, gestureCooldownMs: 1000, gestureScore: .6,
  objectScore: .5, faceScore: .5, faceMissingMs: 2000, faceSmooth: .2,
};
export const DEFAULT_SETTINGS = {
  brightness: 0, contrast: 1.3, gamma: 1.4, blackPoint: .08, emaAlpha: .35, glyphHysteresis: .04,
  cellScaleBase: 2, bgBlockBrightness: .30, bgDarken: .25, particleDensity: 1,
  segmenter: true, objects: true, gestures: true, face: true, objectScore: .5, gestureScore: .6,
  autoDegrade: true,
};
export type Settings = typeof DEFAULT_SETTINGS;
export const SETTING_RANGES: Partial<Record<keyof Settings, readonly [number, number]>> = {
  brightness: [-.5,.5], contrast: [.5,2.5], gamma: [.5,2.5], blackPoint: [0,.4], emaAlpha: [.1,1], glyphHysteresis: [0,.15],
  cellScaleBase: [2,3], bgBlockBrightness: [0,.6], bgDarken: [0,1], particleDensity: [0,2], objectScore: [.3,.9], gestureScore: [.3,.9],
};
