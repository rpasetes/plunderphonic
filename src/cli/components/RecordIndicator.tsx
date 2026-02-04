import React from 'react';
import { Box, Text } from 'ink';
import type { AppMode } from '../../core/types';
import { INDICATORS } from '../../theme/tokens';

interface RecordIndicatorProps {
  mode: AppMode;
  recordingTime?: number;
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toFixed(1).padStart(4, '0')}`;
}

export function RecordIndicator({ mode, recordingTime = 0 }: RecordIndicatorProps) {
  if (mode === 'idle') {
    return (
      <Box flexDirection="column" alignItems="center">
        <Box>
          <Text color="green">{INDICATORS.idle}</Text>
          <Text> READY TO RECORD</Text>
        </Box>
        <Text dimColor>press [space] to start</Text>
      </Box>
    );
  }

  if (mode === 'recording') {
    return (
      <Box flexDirection="column" alignItems="center">
        <Box>
          <Text color="red">{INDICATORS.recording}</Text>
          <Text color="red"> RECORDING</Text>
          <Text>  {formatTime(recordingTime)}</Text>
        </Box>
        <Text dimColor>press [space] to stop</Text>
      </Box>
    );
  }

  return null;
}
