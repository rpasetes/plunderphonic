import React from 'react';
import { Box, Text } from 'ink';
import type { Slice } from '../../core/types';
import { WAVEFORM_BLOCKS, INDICATORS } from '../../theme/tokens';

interface WaveformProps {
  data: number[];
  width: number;
  slices?: Slice[];
  highlightedSlice?: number | null;
  sampleDuration?: number;
}

interface WaveformSegment {
  text: string;
  style: 'normal' | 'marker' | 'highlighted';
}

export function Waveform({
  data,
  width,
  slices = [],
  highlightedSlice = null,
  sampleDuration = 1,
}: WaveformProps) {
  if (data.length === 0) {
    return (
      <Box>
        <Text dimColor>{' '.repeat(width)}</Text>
      </Box>
    );
  }

  const samplesPerChar = data.length / width;
  const segments: WaveformSegment[] = [];
  let currentSegment: WaveformSegment = { text: '', style: 'normal' };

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

    const charTimePos = (i / width) * sampleDuration;

    const isSliceMarker = slices.some((slice) => {
      const markerTime = slice.start;
      const charWidth = sampleDuration / width;
      return Math.abs(charTimePos - markerTime) < charWidth / 2;
    });

    const isHighlighted =
      highlightedSlice !== null &&
      slices[highlightedSlice] &&
      charTimePos >= slices[highlightedSlice].start &&
      charTimePos < slices[highlightedSlice].end;

    const blockIndex = Math.floor(
      Math.max(0, Math.min(1, maxAmp)) * (WAVEFORM_BLOCKS.length - 1)
    );
    const blockChar = WAVEFORM_BLOCKS[blockIndex] ?? WAVEFORM_BLOCKS[0];
    const char = isSliceMarker ? INDICATORS.sliceMarker : blockChar;

    const style = isHighlighted ? 'highlighted' : isSliceMarker ? 'marker' : 'normal';

    if (style === currentSegment.style) {
      currentSegment.text += char;
    } else {
      if (currentSegment.text) {
        segments.push(currentSegment);
      }
      currentSegment = { text: char, style };
    }
  }

  if (currentSegment.text) {
    segments.push(currentSegment);
  }

  return (
    <Box>
      {segments.map((seg, i) => {
        if (seg.style === 'highlighted') {
          return (
            <Text key={i} backgroundColor="yellow" color="black">
              {seg.text}
            </Text>
          );
        }
        if (seg.style === 'marker') {
          return (
            <Text key={i} color="cyan">
              {seg.text}
            </Text>
          );
        }
        return (
          <Text key={i} color="white">
            {seg.text}
          </Text>
        );
      })}
    </Box>
  );
}

interface LiveWaveformProps {
  levels: number[];
  width: number;
}

export function LiveWaveform({ levels, width }: LiveWaveformProps) {
  const displayLevels =
    levels.length >= width
      ? levels.slice(-width)
      : [...Array(width - levels.length).fill(0), ...levels];

  const chars = displayLevels.map((level) => {
    const blockIndex = Math.floor(
      Math.max(0, Math.min(1, level)) * (WAVEFORM_BLOCKS.length - 1)
    );
    return WAVEFORM_BLOCKS[blockIndex];
  });

  return (
    <Box>
      <Text color="red">{chars.join('')}</Text>
      <Text dimColor> (live input)</Text>
    </Box>
  );
}
