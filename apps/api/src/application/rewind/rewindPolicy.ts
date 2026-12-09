// Well past the longest rewind, so a worker still running one is never doubled. Taking it again is safe: each step
// skips what is already done.
export const REWIND_RECLAIM_AFTER_SECONDS = 15 * 60;

// By then the failure is not a passing one.
export const MAX_REWIND_ATTEMPTS = 3;
