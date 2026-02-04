import { spawn, ChildProcess } from 'child_process';
import type { SliceBuffer } from './slicer';

const activePlayers: Map<string, ChildProcess> = new Map();

export async function playSlice(
  slice: SliceBuffer,
  onComplete?: () => void
): Promise<string> {
  const playerId = `slice_${slice.sliceIndex}_${Date.now()}`;

  const wavBuffer = createWavBuffer(slice.audioData, slice.sampleRate);
  const tempPath = `/tmp/plunderphonic/play_${playerId}.wav`;

  const { writeFileSync, mkdirSync, existsSync, unlinkSync } = require('fs');

  if (!existsSync('/tmp/plunderphonic')) {
    mkdirSync('/tmp/plunderphonic', { recursive: true });
  }

  writeFileSync(tempPath, Buffer.from(wavBuffer));

  const player = spawn('afplay', [tempPath], {
    stdio: 'ignore',
  });

  activePlayers.set(playerId, player);

  player.on('exit', () => {
    activePlayers.delete(playerId);
    try {
      unlinkSync(tempPath);
    } catch {}
    onComplete?.();
  });

  player.on('error', () => {
    activePlayers.delete(playerId);
    onComplete?.();
  });

  return playerId;
}

export function stopPlayer(playerId: string): void {
  const player = activePlayers.get(playerId);
  if (player) {
    player.kill();
    activePlayers.delete(playerId);
  }
}

export function stopAllPlayers(): void {
  for (const [id, player] of activePlayers) {
    player.kill();
  }
  activePlayers.clear();
}

function createWavBuffer(audioData: Float32Array, sampleRate: number): ArrayBuffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = audioData.length * bytesPerSample;
  const headerSize = 44;
  const totalSize = headerSize + dataSize;

  const buffer = new ArrayBuffer(totalSize);
  const view = new DataView(buffer);

  writeString(view, 0, 'RIFF');
  view.setUint32(4, totalSize - 8, true);
  writeString(view, 8, 'WAVE');

  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);

  writeString(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < audioData.length; i++) {
    const rawSample = audioData[i] ?? 0;
    const sample = Math.max(-1, Math.min(1, rawSample));
    const intSample = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
    view.setInt16(headerSize + i * 2, intSample, true);
  }

  return buffer;
}

function writeString(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

export async function playFullSample(
  audioData: Float32Array,
  sampleRate: number,
  onComplete?: () => void
): Promise<string> {
  return playSlice(
    {
      sliceIndex: -1,
      audioData,
      sampleRate,
      duration: audioData.length / sampleRate,
    },
    onComplete
  );
}
