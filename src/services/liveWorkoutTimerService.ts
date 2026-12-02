export interface ElapsedTimeParams {
  startedAtTimestamp: number;
  now: number;
  totalPausedMs?: number;
  isPaused?: boolean;
  pausedAtTimestamp?: number | null;
  fallbackSeconds?: number;
}

/**
 * Computes elapsed workout time from authoritative timestamps.
 * Persisted elapsedSeconds is only a fallback for malformed legacy snapshots.
 */
export function calculateElapsedSeconds(params: ElapsedTimeParams): number {
  const {
    startedAtTimestamp,
    now,
    totalPausedMs = 0,
    isPaused = false,
    pausedAtTimestamp = null,
    fallbackSeconds = 0,
  } = params;

  if (!Number.isFinite(startedAtTimestamp) || startedAtTimestamp <= 0) {
    return Math.max(0, Math.floor(fallbackSeconds || 0));
  }

  const endTimestamp = isPaused && Number.isFinite(pausedAtTimestamp)
    ? Number(pausedAtTimestamp)
    : now;

  if (!Number.isFinite(endTimestamp)) {
    return Math.max(0, Math.floor(fallbackSeconds || 0));
  }

  return Math.max(0, Math.floor(
    (endTimestamp - startedAtTimestamp - Math.max(0, totalPausedMs)) / 1000
  ));
}

/** Returns remaining rest seconds from the absolute target timestamp. */
export function calculateRestRemainingSeconds(
  restTargetTimestamp: number,
  now: number,
): number {
  if (!Number.isFinite(restTargetTimestamp) || restTargetTimestamp <= 0) return 0;
  return Math.max(0, Math.ceil((restTargetTimestamp - now) / 1000));
}
