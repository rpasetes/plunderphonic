import React, { useState, useEffect, useCallback, useReducer } from 'react';
import { Box, Text, useInput, useApp } from 'ink';
import { StatusBar, RecordIndicator, Waveform, LiveWaveform, SliceBoxes } from './components';
import { createInitialState, stateReducer, createEmptySample } from '../core/state';
import type { AppState, Sample, KeyboardLayout, Slice } from '../core/types';
import { getSliceForKey, KEYBOARD_MAPPINGS } from '../core/types';
import {
  startRecording,
  stopRecording,
  loadWavFile,
  getRecordingDuration,
  getLiveLevel,
  isBlackholeReady,
} from '../audio/recorder';
import { detectOnsets, calculateWaveformData } from '../audio/analyzer';
import { extractSliceBuffers, type SliceBuffer } from '../audio/slicer';
import { playSlice, stopAllPlayers } from '../audio/player';
import { BOX } from '../theme/tokens';

const WAVEFORM_WIDTH = 60;
const LAYOUT: KeyboardLayout = 'dvorak';

export function App() {
  const { exit } = useApp();
  const [state, dispatch] = useReducer(stateReducer, createInitialState());
  const [sliceBuffers, setSliceBuffers] = useState<SliceBuffer[]>([]);
  const [highlightedSlice, setHighlightedSlice] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [audioStatus, setAudioStatus] = useState<{ ready: boolean; message: string }>({ ready: false, message: 'Checking audio...' });

  // Check BlackHole status on mount
  useEffect(() => {
    const status = isBlackholeReady();
    setAudioStatus(status);
  }, []);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;

    if (state.mode === 'recording') {
      interval = setInterval(() => {
        dispatch({ type: 'UPDATE_RECORDING_TIME', time: getRecordingDuration() });

        const level = getLiveLevel();
        dispatch({ type: 'UPDATE_LIVE_INPUT', levels: [...state.liveInputLevel, level].slice(-WAVEFORM_WIDTH) });
      }, 50); // Poll faster to match Swift's ~50ms output rate
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [state.mode, state.liveInputLevel]);

  const handleStartRecording = useCallback(async () => {
    // Re-check audio status before recording
    const status = isBlackholeReady();
    setAudioStatus(status);

    if (!status.ready) {
      setError('BlackHole not ready. Install and reboot first.');
      return;
    }

    try {
      setError(null);
      await startRecording();
      dispatch({ type: 'START_RECORDING' });
    } catch (err) {
      setError(`Recording failed: ${err}`);
    }
  }, []);

  const handleStopRecording = useCallback(async () => {
    try {
      const filePath = await stopRecording();
      if (!filePath) {
        dispatch({ type: 'CLEAR' });
        return;
      }

      await new Promise((resolve) => setTimeout(resolve, 500));

      const wavData = await loadWavFile(filePath);
      if (!wavData) {
        setError('Failed to load recorded audio');
        dispatch({ type: 'CLEAR' });
        return;
      }

      const slices = detectOnsets(wavData.audioData, wavData.sampleRate, {
        threshold: 0.4,  // Higher = less sensitive, fewer false slices
        minSliceDuration: 0.15,  // Minimum 150ms per slice
        maxSlices: 16,
      });

      const sample: Sample = {
        ...createEmptySample(),
        filePath,
        duration: wavData.duration,
        slices,
        audioBuffer: wavData.audioData,
        sampleRate: wavData.sampleRate,
      };

      const waveformData = calculateWaveformData(wavData.audioData, WAVEFORM_WIDTH);
      dispatch({ type: 'SET_WAVEFORM', data: waveformData });
      dispatch({ type: 'STOP_RECORDING', sample });

      const buffers = extractSliceBuffers(sample);
      setSliceBuffers(buffers);
    } catch (err) {
      setError(`Processing failed: ${err}`);
      dispatch({ type: 'CLEAR' });
    }
  }, []);

  const handleTrigger = useCallback(
    (key: string) => {
      if (state.mode !== 'loaded' || !state.sample) return;

      const sliceIndex = getSliceForKey(key, LAYOUT);
      if (sliceIndex === null || sliceIndex >= state.sample.slices.length) return;

      const buffer = sliceBuffers[sliceIndex];
      if (!buffer) return;

      dispatch({ type: 'TRIGGER_PAD', key });
      setHighlightedSlice(sliceIndex);

      playSlice(buffer, () => {
        dispatch({ type: 'RELEASE_PAD', key });
        setHighlightedSlice(null);
      });
    },
    [state.mode, state.sample, sliceBuffers]
  );

  const handleClear = useCallback(() => {
    stopAllPlayers();
    setSliceBuffers([]);
    setHighlightedSlice(null);
    setError(null);
    dispatch({ type: 'CLEAR' });
  }, []);

  useInput((input, key) => {
    if (key.escape) {
      if (state.mode === 'idle') {
        exit();
      } else {
        handleClear();
      }
      return;
    }

    if (input === ' ') {
      if (state.mode === 'idle' || state.mode === 'loaded') {
        handleClear();
        handleStartRecording();
      } else if (state.mode === 'recording') {
        handleStopRecording();
      }
      return;
    }

    if (key.tab && state.mode === 'loaded' && state.sample?.audioBuffer) {
      import('../audio/player').then(({ playFullSample }) => {
        playFullSample(state.sample!.audioBuffer!, state.sample!.sampleRate);
      });
      return;
    }

    if (state.mode === 'loaded') {
      handleTrigger(input);
    }
  });

  const renderFrame = (children: React.ReactNode) => {
    const width = 64;
    const topBorder = BOX.topLeft + BOX.horizontal.repeat(width - 2) + BOX.topRight;
    const bottomBorder = BOX.bottomLeft + BOX.horizontal.repeat(width - 2) + BOX.bottomRight;
    const divider = BOX.teeRight + BOX.horizontal.repeat(width - 2) + BOX.teeLeft;

    return (
      <Box flexDirection="column">
        <Text>{topBorder}</Text>
        <Box>
          <Text>{BOX.vertical}</Text>
          <Box width={width - 2} paddingX={1}>
            <StatusBar sample={state.sample} />
          </Box>
          <Text>{BOX.vertical}</Text>
        </Box>
        <Text>{divider}</Text>
        <Box>
          <Text>{BOX.vertical}</Text>
          <Box
            width={width - 2}
            flexDirection="column"
            paddingX={1}
            paddingY={1}
          >
            {children}
          </Box>
          <Text>{BOX.vertical}</Text>
        </Box>
        <Text>{bottomBorder}</Text>
      </Box>
    );
  };

  if (state.mode === 'idle') {
    return renderFrame(
      <Box flexDirection="column" alignItems="center" paddingY={2}>
        <RecordIndicator mode="idle" />
        <Box marginTop={1}>
          <Text color={audioStatus.ready ? 'green' : 'yellow'}>
            {audioStatus.ready ? '●' : '○'} {audioStatus.message}
          </Text>
        </Box>
        {error && (
          <Box marginTop={1}>
            <Text color="red">{error}</Text>
          </Box>
        )}
        {!audioStatus.ready && (
          <Box marginTop={1} flexDirection="column" alignItems="center">
            <Text dimColor>After installing, reboot and set up Multi-Output Device</Text>
            <Text dimColor>in Audio MIDI Setup to hear + record audio</Text>
          </Box>
        )}
      </Box>
    );
  }

  if (state.mode === 'recording') {
    return renderFrame(
      <Box flexDirection="column" alignItems="center" paddingY={1}>
        <RecordIndicator mode="recording" recordingTime={state.recordingTime} />
        <Box marginTop={1}>
          <LiveWaveform levels={state.liveInputLevel} width={WAVEFORM_WIDTH - 16} />
        </Box>
      </Box>
    );
  }

  return renderFrame(
    <Box flexDirection="column">
      <Box marginBottom={1} justifyContent="center">
        <Waveform
          data={state.waveformData}
          width={WAVEFORM_WIDTH}
          slices={state.sample?.slices || []}
          highlightedSlice={highlightedSlice}
          sampleDuration={state.sample?.duration || 1}
        />
      </Box>
      <SliceBoxes
        slices={state.sample?.slices || []}
        triggeredPads={state.triggeredPads}
        layout={LAYOUT}
      />
      <Box marginTop={1} justifyContent="center">
        <Text dimColor>
          [space] new recording  [tab] play full  [esc] clear
        </Text>
      </Box>
    </Box>
  );
}
