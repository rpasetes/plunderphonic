import type { AppState, Sample, KeyboardLayout } from './types';

export function createInitialState(): AppState {
  return {
    mode: 'idle',
    recordingTime: 0,
    sample: null,
    triggeredPads: new Set(),
    waveformData: [],
    liveInputLevel: [],
  };
}

export function createEmptySample(): Sample {
  return {
    id: crypto.randomUUID(),
    filePath: '',
    name: `recording_${Date.now()}`,
    duration: 0,
    bpm: null,
    slices: [],
    keyMapping: {},
    audioBuffer: null,
    sampleRate: 44100,
  };
}

export type StateAction =
  | { type: 'START_RECORDING' }
  | { type: 'STOP_RECORDING'; sample: Sample }
  | { type: 'UPDATE_RECORDING_TIME'; time: number }
  | { type: 'UPDATE_LIVE_INPUT'; levels: number[] }
  | { type: 'TRIGGER_PAD'; key: string }
  | { type: 'RELEASE_PAD'; key: string }
  | { type: 'CLEAR' }
  | { type: 'SET_WAVEFORM'; data: number[] };

export function stateReducer(state: AppState, action: StateAction): AppState {
  switch (action.type) {
    case 'START_RECORDING':
      return {
        ...state,
        mode: 'recording',
        recordingTime: 0,
        sample: null,
        waveformData: [],
        liveInputLevel: [],
      };

    case 'STOP_RECORDING':
      return {
        ...state,
        mode: 'loaded',
        sample: action.sample,
        liveInputLevel: [],
      };

    case 'UPDATE_RECORDING_TIME':
      return {
        ...state,
        recordingTime: action.time,
      };

    case 'UPDATE_LIVE_INPUT':
      return {
        ...state,
        liveInputLevel: action.levels,
      };

    case 'TRIGGER_PAD': {
      const newTriggered = new Set(state.triggeredPads);
      newTriggered.add(action.key);
      return {
        ...state,
        triggeredPads: newTriggered,
      };
    }

    case 'RELEASE_PAD': {
      const newTriggered = new Set(state.triggeredPads);
      newTriggered.delete(action.key);
      return {
        ...state,
        triggeredPads: newTriggered,
      };
    }

    case 'CLEAR':
      return createInitialState();

    case 'SET_WAVEFORM':
      return {
        ...state,
        waveformData: action.data,
      };

    default:
      return state;
  }
}
