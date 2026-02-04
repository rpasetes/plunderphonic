export interface Slice {
  start: number;
  end: number;
  confidence: number;
  label?: string;
}

export interface Sample {
  id: string;
  sourceUrl?: string;
  filePath: string;
  name: string;
  duration: number;
  bpm: number | null;
  slices: Slice[];
  keyMapping: Record<string, number>;
  audioBuffer: Float32Array | null;
  sampleRate: number;
}

export type AppMode = 'idle' | 'recording' | 'loaded';

export interface PadState {
  key: string;
  sliceIndex: number | null;
  isTriggered: boolean;
}

export interface AppState {
  mode: AppMode;
  recordingTime: number;
  sample: Sample | null;
  triggeredPads: Set<string>;
  waveformData: number[];
  liveInputLevel: number[];
}

export type KeyboardLayout = 'dvorak' | 'qwerty';

export interface KeyMapping {
  homeRow: string[];
  upperRow: string[];
  order: number[];
}

export const KEYBOARD_MAPPINGS: Record<KeyboardLayout, KeyMapping> = {
  dvorak: {
    homeRow: ['a', 'o', 'e', 'u', 'h', 't', 'n', 's'],
    upperRow: ["'", ',', '.', 'p', 'g', 'c', 'r', 'l'],
    order: [7, 5, 3, 1, 2, 4, 6, 8, 15, 13, 11, 9, 10, 12, 14, 16],
  },
  qwerty: {
    homeRow: ['a', 's', 'd', 'f', 'j', 'k', 'l', ';'],
    upperRow: ['q', 'w', 'e', 'r', 'u', 'i', 'o', 'p'],
    order: [7, 5, 3, 1, 2, 4, 6, 8, 15, 13, 11, 9, 10, 12, 14, 16],
  },
};

export function getKeyForSlice(
  sliceIndex: number,
  layout: KeyboardLayout
): string | null {
  const mapping = KEYBOARD_MAPPINGS[layout];
  const allKeys = [...mapping.homeRow, ...mapping.upperRow];

  for (let i = 0; i < mapping.order.length; i++) {
    const orderVal = mapping.order[i];
    if (orderVal === sliceIndex + 1) {
      return allKeys[i] ?? null;
    }
  }
  return null;
}

export function getSliceForKey(
  key: string,
  layout: KeyboardLayout
): number | null {
  const mapping = KEYBOARD_MAPPINGS[layout];
  const allKeys = [...mapping.homeRow, ...mapping.upperRow];
  const keyIndex = allKeys.indexOf(key.toLowerCase());

  if (keyIndex === -1) return null;
  const sliceOrder = mapping.order[keyIndex];
  if (sliceOrder === undefined) return null;
  return sliceOrder - 1;
}
