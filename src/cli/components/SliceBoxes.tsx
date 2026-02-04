import React from 'react';
import { Box, Text } from 'ink';
import type { Slice, KeyboardLayout } from '../../core/types';
import { KEYBOARD_MAPPINGS, getKeyForSlice } from '../../core/types';
import { PAD_BOX } from '../../theme/tokens';

interface PadProps {
  keyLabel: string;
  sliceIndex: number | null;
  isTriggered: boolean;
  hasSlice: boolean;
}

function Pad({ keyLabel, sliceIndex, isTriggered, hasSlice }: PadProps) {
  const box = isTriggered ? PAD_BOX.triggered : PAD_BOX.normal;
  const content = hasSlice ? keyLabel : ' ';

  if (isTriggered) {
    return (
      <Box flexDirection="column">
        <Text color="yellow">
          {box.topLeft}
          {box.horizontal}
          {box.horizontal}
          {box.horizontal}
          {box.topRight}
        </Text>
        <Text color="yellow">
          {box.vertical} {content} {box.vertical}
        </Text>
        <Text color="yellow">
          {box.bottomLeft}
          {box.horizontal}
          {box.horizontal}
          {box.horizontal}
          {box.bottomRight}
        </Text>
      </Box>
    );
  }

  if (hasSlice) {
    return (
      <Box flexDirection="column">
        <Text>
          {box.topLeft}
          {box.horizontal}
          {box.horizontal}
          {box.horizontal}
          {box.topRight}
        </Text>
        <Text>
          {box.vertical} {content} {box.vertical}
        </Text>
        <Text>
          {box.bottomLeft}
          {box.horizontal}
          {box.horizontal}
          {box.horizontal}
          {box.bottomRight}
        </Text>
      </Box>
    );
  }

  return (
    <Box flexDirection="column">
      <Text dimColor>
        {box.topLeft}
        {box.horizontal}
        {box.horizontal}
        {box.horizontal}
        {box.topRight}
      </Text>
      <Text dimColor>
        {box.vertical}   {box.vertical}
      </Text>
      <Text dimColor>
        {box.bottomLeft}
        {box.horizontal}
        {box.horizontal}
        {box.horizontal}
        {box.bottomRight}
      </Text>
    </Box>
  );
}

interface SliceBoxesProps {
  slices: Slice[];
  triggeredPads: Set<string>;
  layout: KeyboardLayout;
}

export function SliceBoxes({ slices, triggeredPads, layout }: SliceBoxesProps) {
  const mapping = KEYBOARD_MAPPINGS[layout];
  const sliceCount = slices.length;

  const renderRow = (keys: string[], rowLabel: string, sliceRange: string) => {
    return (
      <Box flexDirection="column" marginY={1}>
        <Text dimColor>
          {rowLabel} ({sliceRange}):
        </Text>
        <Box>
          {keys.map((key, idx) => {
            const keyIndex = mapping.homeRow.includes(key)
              ? mapping.homeRow.indexOf(key)
              : mapping.upperRow.indexOf(key) + 8;
            const orderVal = mapping.order[keyIndex] ?? 0;
            const sliceIdx = orderVal - 1;
            const hasSlice = sliceIdx >= 0 && sliceIdx < sliceCount;
            const isTriggered = triggeredPads.has(key);

            return (
              <Box key={key} marginRight={1}>
                <Pad
                  keyLabel={key}
                  sliceIndex={hasSlice ? sliceIdx : null}
                  isTriggered={isTriggered}
                  hasSlice={hasSlice}
                />
              </Box>
            );
          })}
        </Box>
        <Box>
          {keys.map((key, idx) => {
            const keyIndex = mapping.homeRow.includes(key)
              ? mapping.homeRow.indexOf(key)
              : mapping.upperRow.indexOf(key) + 8;
            const sliceIdx = mapping.order[keyIndex] ?? 0;
            return (
              <Box key={`${key}-num`} width={6} justifyContent="center">
                <Text dimColor>({sliceIdx})</Text>
              </Box>
            );
          })}
        </Box>
      </Box>
    );
  };

  return (
    <Box flexDirection="column" paddingX={2}>
      {renderRow(mapping.upperRow, 'upper row', '9-16')}
      {renderRow(mapping.homeRow, 'home row', '1-8')}
    </Box>
  );
}
