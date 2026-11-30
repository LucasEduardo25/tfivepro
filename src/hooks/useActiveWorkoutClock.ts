import { useEffect, useMemo, useRef, useState } from 'react';
import { ActiveWorkoutState } from '../types';
import { calculateElapsedSeconds, calculateRestRemainingSeconds } from '../services/liveWorkoutTimerService';
import { soundEffects } from '../utils/audio';

/**
 * Keeps the one-second display clock local to the component that renders it.
 * The AppContext remains stable between meaningful workout actions.
 */
export function useActiveWorkoutClock(
  activeWorkouts: ActiveWorkoutState[],
): ActiveWorkoutState[] {
  const [now, setNow] = useState(() => Date.now());
  const previousRestingSessions = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (activeWorkouts.length === 0) {
      setNow(Date.now());
      previousRestingSessions.current = new Set();
      return;
    }

    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [activeWorkouts.length]);

  const displayWorkouts = useMemo(
    () => activeWorkouts.map(workout => {
      const elapsedSeconds = workout.isPaused
        ? calculateElapsedSeconds({
            startedAtTimestamp: workout.startedAtTimestamp,
            now,
            totalPausedMs: workout.totalPausedMs,
            isPaused: true,
            pausedAtTimestamp: workout.pausedAtTimestamp,
            fallbackSeconds: workout.elapsedSeconds,
          })
        : calculateElapsedSeconds({
            startedAtTimestamp: workout.startedAtTimestamp,
            now,
            totalPausedMs: workout.totalPausedMs,
            fallbackSeconds: workout.elapsedSeconds,
          });

      const restTimerSeconds = workout.isRestActive && workout.restTargetTimestamp
        ? calculateRestRemainingSeconds(workout.restTargetTimestamp, now)
        : 0;

      return {
        ...workout,
        elapsedSeconds,
        restTimerSeconds,
        isRestActive: workout.isRestActive && restTimerSeconds > 0,
      };
    }),
    [activeWorkouts, now],
  );

  useEffect(() => {
    const currentlyResting = new Set<string>();

    for (const workout of activeWorkouts) {
      if (!workout.isRestActive || !workout.restTargetTimestamp) continue;

      const remaining = calculateRestRemainingSeconds(workout.restTargetTimestamp, now);
      if (remaining > 0) {
        currentlyResting.add(workout.sessionId);
      } else if (previousRestingSessions.current.has(workout.sessionId)) {
        soundEffects.playRestFinished();
      }
    }

    previousRestingSessions.current = currentlyResting;
  }, [activeWorkouts, now]);

  return displayWorkouts;
}
