import { spawn, ChildProcess, execSync } from 'child_process';
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

export interface AudioDeviceStatus {
  blackholeInstalled: boolean;
  blackholeDeviceName: string | null;
  availableInputDevices: string[];
}

export function checkAudioDevices(): AudioDeviceStatus {
  try {
    // List audio devices using system_profiler
    const output = execSync('system_profiler SPAudioDataType 2>/dev/null', {
      encoding: 'utf-8',
      timeout: 5000,
    });

    const lines = output.split('\n');
    const devices: string[] = [];
    let blackholeDevice: string | null = null;

    for (const line of lines) {
      // Look for device names (they're indented with specific pattern)
      const trimmed = line.trim();
      if (trimmed.endsWith(':') && !trimmed.includes('Audio') && !trimmed.includes('Devices') && !trimmed.includes('Properties')) {
        const deviceName = trimmed.slice(0, -1);
        devices.push(deviceName);
        if (deviceName.toLowerCase().includes('blackhole')) {
          blackholeDevice = deviceName;
        }
      }
    }

    return {
      blackholeInstalled: blackholeDevice !== null,
      blackholeDeviceName: blackholeDevice,
      availableInputDevices: devices,
    };
  } catch {
    return {
      blackholeInstalled: false,
      blackholeDeviceName: null,
      availableInputDevices: [],
    };
  }
}

export function isBlackholeReady(): { ready: boolean; message: string } {
  const status = checkAudioDevices();

  if (!status.blackholeInstalled) {
    return {
      ready: false,
      message: 'BlackHole not installed. Run: brew install blackhole-2ch',
    };
  }

  return {
    ready: true,
    message: `BlackHole ready: ${status.blackholeDeviceName}`,
  };
}

export interface RecorderOptions {
  outputPath?: string;
  sampleRate?: number;
  useMock?: boolean;
}

export interface RecorderState {
  isRecording: boolean;
  startTime: number | null;
  outputPath: string | null;
}

let recorderProcess: ChildProcess | null = null;
let recorderState: RecorderState = {
  isRecording: false,
  startTime: null,
  outputPath: null,
};
let currentAudioLevel: number = 0;
let stdoutBuffer: string = '';

const TEMP_DIR = '/tmp/plunderphonic';

function ensureTempDir() {
  if (!existsSync(TEMP_DIR)) {
    mkdirSync(TEMP_DIR, { recursive: true });
  }
}

function getSwiftHelperPath(): string | null {
  const paths = [
    join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'swift', 'audio-capture'),
    join(process.cwd(), 'swift', 'audio-capture'),
  ];

  for (const p of paths) {
    if (existsSync(p)) {
      return p;
    }
  }
  return null;
}

export async function startRecording(options: RecorderOptions = {}): Promise<void> {
  if (recorderState.isRecording) {
    throw new Error('Already recording');
  }

  ensureTempDir();

  const outputPath = options.outputPath || join(TEMP_DIR, `recording_${Date.now()}.wav`);

  const swiftHelperPath = getSwiftHelperPath();

  if (swiftHelperPath && !options.useMock) {
    recorderProcess = spawn(swiftHelperPath, ['--output', outputPath], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    recorderProcess.stdout?.on('data', (data) => {
      stdoutBuffer += data.toString();
      // Parse complete JSON lines
      const lines = stdoutBuffer.split('\n');
      stdoutBuffer = lines.pop() || ''; // Keep incomplete line in buffer
      for (const line of lines) {
        if (line.trim()) {
          try {
            const parsed = JSON.parse(line);
            if (typeof parsed.level === 'number') {
              currentAudioLevel = parsed.level;
            }
          } catch {
            // Ignore malformed JSON
          }
        }
      }
    });

    recorderProcess.stderr?.on('data', (data) => {
      // Log stderr for debugging
      // console.error(`[swift]: ${data}`);
    });
  } else {
    // Fallback: Use sox if available, otherwise mock
    recorderProcess = spawn('sox', ['-d', '-c', '1', '-r', '44100', outputPath], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });
  }

  recorderState = {
    isRecording: true,
    startTime: Date.now(),
    outputPath,
  };

  recorderProcess.on('error', (err) => {
    // If sox fails too, create a mock recording
    if (!options.useMock) {
      createMockRecording(outputPath, 3);
    }
    recorderState.isRecording = false;
  });

  recorderProcess.on('exit', () => {
    // Recording complete
  });
}

export async function stopRecording(): Promise<string | null> {
  if (!recorderState.isRecording) {
    return null;
  }

  const outputPath = recorderState.outputPath;
  const recordingStartTime = recorderState.startTime;

  return new Promise((resolve) => {
    const cleanup = () => {
      // If no file was created, create a mock
      if (outputPath && !existsSync(outputPath)) {
        const duration = recordingStartTime
          ? (Date.now() - recordingStartTime) / 1000
          : 3;
        createMockRecording(outputPath, Math.max(1, Math.min(duration, 10)));
      }

      recorderState = {
        isRecording: false,
        startTime: null,
        outputPath: null,
      };
      recorderProcess = null;
      currentAudioLevel = 0;
      stdoutBuffer = '';

      resolve(outputPath);
    };

    if (!recorderProcess) {
      cleanup();
      return;
    }

    const timeout = setTimeout(() => {
      if (recorderProcess) {
        recorderProcess.kill('SIGTERM');
      }
      cleanup();
    }, 2000);

    recorderProcess.on('exit', () => {
      clearTimeout(timeout);
      cleanup();
    });

    recorderProcess.kill('SIGINT');
  });
}

export function getRecordingState(): RecorderState {
  return { ...recorderState };
}

export function getRecordingDuration(): number {
  if (!recorderState.isRecording || !recorderState.startTime) {
    return 0;
  }
  return (Date.now() - recorderState.startTime) / 1000;
}

export function getLiveLevel(): number {
  return currentAudioLevel;
}

function createMockRecording(filePath: string, durationSec: number): void {
  const sampleRate = 44100;
  const numSamples = Math.floor(sampleRate * durationSec);

  // Generate some interesting audio with multiple frequencies
  const audioData = new Float32Array(numSamples);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;

    // Create beats every ~0.5 seconds with quick decay
    const beatPeriod = 0.5;
    const beatPhase = (t % beatPeriod) / beatPeriod;
    const beatEnvelope = beatPhase < 0.1 ? Math.exp(-beatPhase * 30) : 0;

    // Mix of frequencies
    const bass = Math.sin(2 * Math.PI * 80 * t) * beatEnvelope * 0.5;
    const mid = Math.sin(2 * Math.PI * 220 * t) * beatEnvelope * 0.3;
    const high = Math.sin(2 * Math.PI * 440 * t) * beatEnvelope * 0.2;

    // Add some variation
    const noise = (Math.random() - 0.5) * 0.05 * beatEnvelope;

    audioData[i] = bass + mid + high + noise;
  }

  const wavBuffer = createWavBuffer(audioData, sampleRate);
  writeFileSync(filePath, Buffer.from(wavBuffer));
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

  // RIFF header
  writeString(view, 0, 'RIFF');
  view.setUint32(4, totalSize - 8, true);
  writeString(view, 8, 'WAVE');

  // fmt chunk
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);

  // data chunk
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

export async function loadWavFile(filePath: string): Promise<{
  audioData: Float32Array;
  sampleRate: number;
  duration: number;
} | null> {
  try {
    if (!existsSync(filePath)) {
      return null;
    }

    const buffer = readFileSync(filePath);

    // Parse WAV header
    const riff = buffer.toString('ascii', 0, 4);
    if (riff !== 'RIFF') {
      return null;
    }

    const wave = buffer.toString('ascii', 8, 12);
    if (wave !== 'WAVE') {
      return null;
    }

    const sampleRate = buffer.readUInt32LE(24);
    const bitsPerSample = buffer.readUInt16LE(34);

    // Find data chunk
    let dataStart = 36;
    while (dataStart < buffer.length - 8) {
      const chunkId = buffer.toString('ascii', dataStart, dataStart + 4);
      const chunkSize = buffer.readUInt32LE(dataStart + 4);

      if (chunkId === 'data') {
        dataStart += 8;
        break;
      }
      dataStart += 8 + chunkSize;
    }

    if (dataStart >= buffer.length) {
      return null;
    }

    const dataSize = buffer.length - dataStart;
    const samples = Math.floor(dataSize / (bitsPerSample / 8));

    const audioData = new Float32Array(samples);

    if (bitsPerSample === 16) {
      for (let i = 0; i < samples; i++) {
        const offset = dataStart + i * 2;
        if (offset + 1 < buffer.length) {
          const sample = buffer.readInt16LE(offset);
          audioData[i] = sample / 32768;
        }
      }
    } else if (bitsPerSample === 32) {
      for (let i = 0; i < samples; i++) {
        const offset = dataStart + i * 4;
        if (offset + 3 < buffer.length) {
          audioData[i] = buffer.readFloatLE(offset);
        }
      }
    }

    return {
      audioData,
      sampleRate,
      duration: samples / sampleRate,
    };
  } catch (error) {
    console.error('Error loading WAV file:', error);
    return null;
  }
}

export function cleanupTempFiles(): void {
  const { readdirSync, unlinkSync } = require('fs');
  if (existsSync(TEMP_DIR)) {
    try {
      const files = readdirSync(TEMP_DIR);
      for (const file of files) {
        try {
          unlinkSync(join(TEMP_DIR, file));
        } catch {}
      }
    } catch {}
  }
}
