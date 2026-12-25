export type {
  Pattern,
  StrudelFormat,
  Track as BaseTrack,
} from "@fcador/apx-ds";

import type { Track as BaseTrack, Pattern, StrudelFormat } from "@fcador/apx-ds";

export interface Track extends BaseTrack {
  asset: ReturnType<typeof require>;
}

export interface SequencerState {
  tracks: Track[];
  isPlaying: boolean;
  currentStep: number;
  bpm: number;
  strudelFormat: StrudelFormat;
  isAudioReady: boolean;
}

export interface SequencerActions {
  togglePlay: () => void;
  stop: () => void;
  setPulses: (trackId: string, pulses: number) => void;
  setSteps: (trackId: string, steps: number) => void;
  setRotation: (trackId: string, rotation: number) => void;
  setVolume: (trackId: string, volume: number) => void;
  setBpm: (bpm: number) => void;
  toggleStrudelFormat: () => void;
  setCurrentStep: (step: number) => void;
  setAudioReady: (ready: boolean) => void;
  getStrudelCode: () => string;
}

export type SequencerStore = SequencerState & SequencerActions;
