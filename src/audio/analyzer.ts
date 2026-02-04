import type { Slice } from '../core/types';

interface OnsetDetectionOptions {
  threshold?: number;
  minSliceDuration?: number;
  maxSlices?: number;
}

export function detectOnsets(
  audioData: Float32Array,
  sampleRate: number,
  options: OnsetDetectionOptions = {}
): Slice[] {
  const {
    threshold = 0.3,
    minSliceDuration = 0.1,
    maxSlices = 16,
  } = options;

  const slices: Slice[] = [];
  const windowSize = Math.floor(sampleRate * 0.01);
  const hopSize = Math.floor(windowSize / 2);
  const minSamples = Math.floor(sampleRate * minSliceDuration);

  const energyValues: number[] = [];
  for (let i = 0; i < audioData.length - windowSize; i += hopSize) {
    let energy = 0;
    for (let j = 0; j < windowSize; j++) {
      const sample = audioData[i + j];
      if (sample !== undefined) {
        energy += sample * sample;
      }
    }
    energyValues.push(Math.sqrt(energy / windowSize));
  }

  const maxEnergy = Math.max(...energyValues, 0.001);
  const normalizedEnergy = energyValues.map((e) => e / maxEnergy);

  const onsetFrames: number[] = [];
  for (let i = 1; i < normalizedEnergy.length; i++) {
    const current = normalizedEnergy[i];
    const prev = normalizedEnergy[i - 1];
    if (current === undefined || prev === undefined) continue;

    const diff = current - prev;
    if (diff > threshold && current > threshold * 0.5) {
      const samplePos = i * hopSize;
      const lastOnset = onsetFrames[onsetFrames.length - 1];
      if (onsetFrames.length === 0 || (lastOnset !== undefined && samplePos - lastOnset >= minSamples)) {
        onsetFrames.push(samplePos);
      }
    }
  }

  const firstOnset = onsetFrames[0];
  if (onsetFrames.length === 0 || (firstOnset !== undefined && firstOnset > minSamples)) {
    onsetFrames.unshift(0);
  }

  const limitedOnsets = onsetFrames.slice(0, maxSlices);

  for (let i = 0; i < limitedOnsets.length; i++) {
    const startSample = limitedOnsets[i];
    const nextSample = limitedOnsets[i + 1];
    if (startSample === undefined) continue;

    const start = startSample / sampleRate;
    const end = nextSample !== undefined
      ? nextSample / sampleRate
      : audioData.length / sampleRate;

    slices.push({
      start,
      end,
      confidence: 1.0,
    });
  }

  return slices;
}

export function calculateWaveformData(
  audioData: Float32Array,
  numPoints: number
): number[] {
  if (audioData.length === 0) return [];

  const result: number[] = [];
  const samplesPerPoint = audioData.length / numPoints;

  for (let i = 0; i < numPoints; i++) {
    const start = Math.floor(i * samplesPerPoint);
    const end = Math.floor((i + 1) * samplesPerPoint);

    let maxAmp = 0;
    for (let j = start; j < end && j < audioData.length; j++) {
      const sample = audioData[j];
      if (sample !== undefined) {
        maxAmp = Math.max(maxAmp, Math.abs(sample));
      }
    }
    result.push(maxAmp);
  }

  return result;
}
