export const WAVEFORM_BLOCKS = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'] as const;

export const BOX = {
  topLeft: '╭',
  topRight: '╮',
  bottomLeft: '╰',
  bottomRight: '╯',
  horizontal: '─',
  vertical: '│',
  teeDown: '┬',
  teeUp: '┴',
  teeRight: '├',
  teeLeft: '┤',
  cross: '┼',
} as const;

export const PAD_BOX = {
  normal: {
    topLeft: '┌',
    topRight: '┐',
    bottomLeft: '└',
    bottomRight: '┘',
    horizontal: '─',
    vertical: '│',
  },
  triggered: {
    topLeft: '╔',
    topRight: '╗',
    bottomLeft: '╚',
    bottomRight: '╝',
    horizontal: '═',
    vertical: '║',
  },
} as const;

export const INDICATORS = {
  idle: '○',
  recording: '●',
  sliceMarker: '│',
} as const;

export const COLORS = {
  dim: 'gray',
  normal: 'white',
  highlight: 'cyan',
  recording: 'red',
  triggered: 'yellow',
} as const;

export function amplitudeToBlock(amplitude: number): string {
  const normalized = Math.max(0, Math.min(1, amplitude));
  const index = Math.floor(normalized * (WAVEFORM_BLOCKS.length - 1));
  return WAVEFORM_BLOCKS[index] ?? WAVEFORM_BLOCKS[0];
}

export function generateWaveformString(
  data: number[],
  width: number,
  sliceMarkers?: number[]
): string {
  if (data.length === 0) return ' '.repeat(width);

  const result: string[] = [];
  const samplesPerChar = data.length / width;

  for (let i = 0; i < width; i++) {
    const startIdx = Math.floor(i * samplesPerChar);
    const endIdx = Math.floor((i + 1) * samplesPerChar);

    let maxAmp = 0;
    for (let j = startIdx; j < endIdx && j < data.length; j++) {
      const sample = data[j];
      if (sample !== undefined) {
        maxAmp = Math.max(maxAmp, Math.abs(sample));
      }
    }

    const charPos = i / width;
    const isSliceMarker = sliceMarkers?.some((marker) => {
      const markerPos = marker;
      return Math.abs(charPos - markerPos) < 1 / width;
    });

    if (isSliceMarker) {
      result.push(INDICATORS.sliceMarker);
    } else {
      result.push(amplitudeToBlock(maxAmp));
    }
  }

  return result.join('');
}
