import { rotatePattern } from "../utils/euclidean";
import type { Track } from "../types/sequencer";

export const SCHEDULE_AHEAD_TIME = 0.1;
export const LOOKAHEAD_INTERVAL = 25;
export const START_OFFSET = 0.05;

export type SchedulableTrack = Pick<Track, "id" | "steps" | "pattern" | "rotation">;

export interface SchedulerState {
  nextStepTime: number;
  nextStep: number;
}

export interface ScheduledStep {
  step: number;
  time: number;
  trackIds: string[];
}

export interface ScheduleWindowResult {
  events: ScheduledStep[];
  state: SchedulerState;
}

export function getStepDuration(bpm: number): number {
  return 60 / bpm / 4;
}

export function getTriggeredTrackIds(
  tracks: SchedulableTrack[],
  step: number
): string[] {
  return tracks
    .filter((track) => {
      if (track.steps <= 0) return false;
      const rotated = rotatePattern(track.pattern, track.rotation);
      return rotated[step % track.steps] === 1;
    })
    .map((track) => track.id);
}

export function scheduleWindow(
  state: SchedulerState,
  now: number,
  aheadTime: number,
  bpm: number,
  tracks: SchedulableTrack[]
): ScheduleWindowResult {
  const stepDuration = getStepDuration(bpm);
  const events: ScheduledStep[] = [];
  let { nextStepTime, nextStep } = state;

  while (nextStepTime < now + aheadTime) {
    events.push({
      step: nextStep,
      time: nextStepTime,
      trackIds: getTriggeredTrackIds(tracks, nextStep),
    });
    nextStepTime += stepDuration;
    nextStep += 1;
  }

  return { events, state: { nextStepTime, nextStep } };
}
