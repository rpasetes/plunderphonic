import React from 'react';
import { Box, Text } from 'ink';
import type { Sample } from '../../core/types';

interface StatusBarProps {
  sample: Sample | null;
}

export function StatusBar({ sample }: StatusBarProps) {
  if (!sample) {
    return (
      <Box>
        <Text bold color="cyan">
          p l u n d e r p h o n i c
        </Text>
      </Box>
    );
  }

  return (
    <Box>
      <Text bold color="cyan">
        p l u n d e r p h o n i c
      </Text>
      <Text dimColor>  ·  </Text>
      <Text>{sample.name}</Text>
      <Text dimColor>  ({sample.slices.length} slices)</Text>
    </Box>
  );
}
