import {
  getStepDuration,
  getTriggeredTrackIds,
  scheduleWindow,
  type SchedulableTrack,
} from "../useAudioScheduler";
import { generateEuclideanPattern } from "../../utils/euclidean";

const makeTrack = (
  id: string,
  steps: number,
  pulses: number,
  rotation = 0
): SchedulableTrack => ({
  id,
  steps,
  rotation,
  pattern: generateEuclideanPattern(steps, pulses),
});

const fourOnTheFloor = makeTrack("kick", 16, 4);

describe("getStepDuration", () => {
  it("returns a sixteenth note duration", () => {
    expect(getStepDuration(120)).toBeCloseTo(0.125);
    expect(getStepDuration(60)).toBeCloseTo(0.25);
  });
});

describe("scheduleWindow", () => {
  it("schedules every step that starts inside the window", () => {
    const result = scheduleWindow(
      { nextStepTime: 0, nextStep: 0 },
      0,
      0.3,
      120,
      [fourOnTheFloor]
    );
    expect(result.events.map((e) => e.step)).toEqual([0, 1, 2]);
    expect(result.state.nextStep).toBe(3);
    expect(result.state.nextStepTime).toBeCloseTo(0.375);
  });

  it("spaces steps according to the bpm", () => {
    const result = scheduleWindow(
      { nextStepTime: 0, nextStep: 0 },
      0,
      0.5,
      150,
      []
    );
    const times = result.events.map((e) => e.time);
    expect(times[1] - times[0]).toBeCloseTo(0.1);
    expect(times[2] - times[1]).toBeCloseTo(0.1);
  });

  it("returns no events when the next step is beyond the window", () => {
    const state = { nextStepTime: 1, nextStep: 8 };
    const result = scheduleWindow(state, 0.5, 0.1, 120, [fourOnTheFloor]);
    expect(result.events).toEqual([]);
    expect(result.state).toEqual(state);
  });

  it("keeps counting when the bpm changes between calls", () => {
    const first = scheduleWindow(
      { nextStepTime: 0, nextStep: 0 },
      0,
      0.2,
      120,
      []
    );
    const second = scheduleWindow(first.state, 0.25, 0.2, 140, []);
    expect(second.events[0].step).toBe(first.state.nextStep);
    expect(second.events[0].time).toBeCloseTo(first.state.nextStepTime);
    expect(second.events[1].time - second.events[0].time).toBeCloseTo(
      getStepDuration(140)
    );
  });

  it("triggers tracks whose pattern is on at the step", () => {
    const result = scheduleWindow(
      { nextStepTime: 0, nextStep: 0 },
      0,
      0.5,
      120,
      [fourOnTheFloor]
    );
    expect(result.events.map((e) => e.trackIds)).toEqual([
      ["kick"],
      [],
      [],
      [],
    ]);
  });
});

describe("getTriggeredTrackIds", () => {
  it("uses the global step modulo each track length", () => {
    const twelve = makeTrack("a", 12, 12);
    const sixteen = makeTrack("b", 16, 1);
    expect(getTriggeredTrackIds([twelve, sixteen], 16)).toEqual(["a", "b"]);

    const sparseTwelve = makeTrack("c", 12, 1);
    expect(getTriggeredTrackIds([sparseTwelve], 16)).toEqual([]);
    expect(getTriggeredTrackIds([sparseTwelve], 24)).toEqual(["c"]);
  });

  it("applies the track rotation", () => {
    const rotated = makeTrack("kick", 16, 4, 1);
    expect(getTriggeredTrackIds([rotated], 0)).toEqual([]);
    expect(getTriggeredTrackIds([rotated], 3)).toEqual(["kick"]);
  });
});
