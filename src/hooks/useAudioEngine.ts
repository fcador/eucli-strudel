import { useEffect, useRef, useCallback } from "react";
import {
  AudioContext,
  AudioBuffer,
  AudioBufferSourceNode,
  AudioManager,
  GainNode,
  decodeAudioData,
} from "react-native-audio-api";
import { useSequencerStore } from "../store/useSequencerStore";
import {
  SCHEDULE_AHEAD_TIME,
  LOOKAHEAD_INTERVAL,
  START_OFFSET,
  scheduleWindow,
  type SchedulerState,
} from "./useAudioScheduler";

interface DisplayStep {
  step: number;
  time: number;
}

const INITIAL_SCHEDULER_STATE: SchedulerState = { nextStepTime: 0, nextStep: 0 };

export function useAudioEngine() {
  const ctxRef = useRef<AudioContext | null>(null);
  const buffersRef = useRef<Map<string, AudioBuffer>>(new Map());
  const gainNodesRef = useRef<Map<string, GainNode>>(new Map());
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const displayQueueRef = useRef<DisplayStep[]>([]);
  const schedulerRef = useRef<SchedulerState>(INITIAL_SCHEDULER_STATE);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const frameRef = useRef<number | null>(null);
  const runIdRef = useRef(0);

  const isPlaying = useSequencerStore((s) => s.isPlaying);
  const isAudioReady = useSequencerStore((s) => s.isAudioReady);
  const tracks = useSequencerStore((s) => s.tracks);
  const setCurrentStep = useSequencerStore((s) => s.setCurrentStep);
  const setAudioReady = useSequencerStore((s) => s.setAudioReady);

  const stopPlayback = useCallback(() => {
    runIdRef.current += 1;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    activeSourcesRef.current.forEach((source) => {
      try {
        source.stop();
      } catch {
        return;
      }
    });
    activeSourcesRef.current.clear();
    displayQueueRef.current = [];
    schedulerRef.current = INITIAL_SCHEDULER_STATE;
  }, []);

  useEffect(() => {
    const ctx = new AudioContext();
    ctxRef.current = ctx;
    let isCancelled = false;

    const initialTracks = useSequencerStore.getState().tracks;
    for (const track of initialTracks) {
      const gainNode = ctx.createGain();
      gainNode.gain.value = track.volume;
      gainNode.connect(ctx.destination);
      gainNodesRef.current.set(track.id, gainNode);
    }

    const loadSounds = async () => {
      const results = await Promise.allSettled(
        initialTracks.map(async (track) => ({
          trackId: track.id,
          buffer: await decodeAudioData(track.asset),
        }))
      );
      if (isCancelled) return;
      results.forEach((result, index) => {
        if (result.status === "fulfilled") {
          buffersRef.current.set(result.value.trackId, result.value.buffer);
        } else {
          console.warn(
            `Failed to decode sample for track ${initialTracks[index].id}`,
            result.reason
          );
        }
      });
      setAudioReady(true);
    };

    loadSounds();

    return () => {
      isCancelled = true;
      stopPlayback();
      ctx.close();
      ctxRef.current = null;
      buffersRef.current.clear();
      gainNodesRef.current.clear();
      setAudioReady(false);
    };
  }, [setAudioReady, stopPlayback]);

  useEffect(() => {
    AudioManager.observeAudioInterruptions(true);
    const subscription = AudioManager.addSystemEventListener(
      "interruption",
      (event) => {
        const { isPlaying: isCurrentlyPlaying, stop } =
          useSequencerStore.getState();
        if (event.type === "began" && isCurrentlyPlaying) stop();
      }
    );

    return () => {
      subscription.remove();
      AudioManager.observeAudioInterruptions(false);
    };
  }, []);

  useEffect(() => {
    for (const track of tracks) {
      const gainNode = gainNodesRef.current.get(track.id);
      if (gainNode && gainNode.gain.value !== track.volume) {
        gainNode.gain.value = track.volume;
      }
    }
  }, [tracks]);

  const playSound = useCallback((trackId: string, time: number) => {
    const ctx = ctxRef.current;
    const buffer = buffersRef.current.get(trackId);
    const gainNode = gainNodesRef.current.get(trackId);
    if (!ctx || !buffer || !gainNode) return;

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(gainNode);
    source.onEnded = () => {
      activeSourcesRef.current.delete(source);
    };
    activeSourcesRef.current.add(source);
    source.start(time);
  }, []);

  useEffect(() => {
    if (!isPlaying || !isAudioReady) {
      stopPlayback();
      return;
    }

    const ctx = ctxRef.current;
    if (!ctx) return;

    runIdRef.current += 1;
    const runId = runIdRef.current;
    const isCurrentRun = () => runIdRef.current === runId;

    const scheduleLoop = () => {
      if (!isCurrentRun()) return;

      const { bpm, tracks: currentTracks } = useSequencerStore.getState();
      const result = scheduleWindow(
        schedulerRef.current,
        ctx.currentTime,
        SCHEDULE_AHEAD_TIME,
        bpm,
        currentTracks
      );
      schedulerRef.current = result.state;

      for (const event of result.events) {
        event.trackIds.forEach((trackId) => playSound(trackId, event.time));
        displayQueueRef.current.push({ step: event.step, time: event.time });
      }

      timerRef.current = setTimeout(scheduleLoop, LOOKAHEAD_INTERVAL);
    };

    const renderLoop = () => {
      if (!isCurrentRun()) return;

      const now = ctx.currentTime;
      const queue = displayQueueRef.current;
      let latestStep: number | null = null;
      while (queue.length > 0 && queue[0].time <= now) {
        latestStep = queue.shift()!.step;
      }
      if (
        latestStep !== null &&
        latestStep !== useSequencerStore.getState().currentStep
      ) {
        setCurrentStep(latestStep);
      }

      frameRef.current = requestAnimationFrame(renderLoop);
    };

    const startPlayback = async () => {
      if (ctx.state === "suspended") {
        await ctx.resume().catch(() => false);
      }
      if (!isCurrentRun()) return;

      schedulerRef.current = {
        nextStepTime: ctx.currentTime + START_OFFSET,
        nextStep: 0,
      };
      scheduleLoop();
      frameRef.current = requestAnimationFrame(renderLoop);
    };

    startPlayback();

    return () => {
      stopPlayback();
    };
  }, [isPlaying, isAudioReady, playSound, stopPlayback, setCurrentStep]);
}
