import type { Slice, Sample } from '../core/types';

export interface SliceBuffer {
  sliceIndex: number;
  audioData: Float32Array;
  sampleRate: number;
  duration: number;
}

export function extractSliceBuffers(sample: Sample): SliceBuffer[] {
  if (!sample.audioBuffer) return [];

  const buffers: SliceBuffer[] = [];

  for (let i = 0; i < sample.slices.length; i++) {
    const slice = sample.slices[i];
    if (!slice) continue;

    const startSample = Math.floor(slice.start * sample.sampleRate);
    const endSample = Math.floor(slice.end * sample.sampleRate);
    const length = endSample - startSample;

    const sliceData = new Float32Array(length);
    for (let j = 0; j < length; j++) {
      sliceData[j] = sample.audioBuffer[startSample + j] ?? 0;
    }

    buffers.push({
      sliceIndex: i,
      audioData: sliceData,
      sampleRate: sample.sampleRate,
      duration: slice.end - slice.start,
    });
  }

  return buffers;
}

export function buildKeyMapping(
  sliceCount: number,
  layout: 'dvorak' | 'qwerty'
): Record<string, number> {
  const mapping: Record<string, number> = {};

  const keyOrders = {
    dvorak: ['u', 'h', 'e', 't', 'o', 'n', 'a', 's', 'p', 'g', '.', 'c', ',', 'r', "'", 'l'],
    qwerty: ['f', 'j', 'd', 'k', 's', 'l', 'a', ';', 'r', 'u', 'e', 'i', 'w', 'o', 'q', 'p'],
  };

  const keys = keyOrders[layout];

  for (let i = 0; i < Math.min(sliceCount, 16); i++) {
    const key = keys[i];
    if (key) {
      mapping[key] = i;
    }
  }

  return mapping;
}
