import { DEFAULT_SETTINGS, SETTING_RANGES, type Settings } from './config';
export function validatePreset(input: unknown): Settings {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Preset must be an object');
  const result = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
    const value = (input as Record<string,unknown>)[key];
    if (typeof value !== typeof DEFAULT_SETTINGS[key]) throw new Error(`Invalid ${key}`);
    if (typeof value === 'number') {
      const range = SETTING_RANGES[key];
      if (!Number.isFinite(value) || (range && (value < range[0] || value > range[1])) || (key === 'cellScaleBase' && value !== 2 && value !== 3)) throw new Error(`Out of range: ${key}`);
    }
    Object.assign(result, { [key]: value });
  }
  return result;
}
export function savePreset(slot: number, settings: Settings): void { localStorage.setItem(`asciiwebcam.preset.${slot}`, JSON.stringify(settings)); localStorage.setItem('asciiwebcam.lastPreset', String(slot)); }
export function loadPreset(slot: number): Settings { const raw = localStorage.getItem(`asciiwebcam.preset.${slot}`); if (!raw) throw new Error('EMPTY SLOT'); const settings = validatePreset(JSON.parse(raw)); localStorage.setItem('asciiwebcam.lastPreset', String(slot)); return settings; }
export function restorePreset(): Settings { try { return loadPreset(Number(localStorage.getItem('asciiwebcam.lastPreset')) || 1); } catch { return { ...DEFAULT_SETTINGS }; } }
