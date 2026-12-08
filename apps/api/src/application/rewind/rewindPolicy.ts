// A rewind claimed by a worker that stopped is taken again after this long: well past the longest
// rewind, so a worker still running one is never doubled. Taking it again is safe, as each step skips
// what is already done.
export const REWIND_RECLAIM_AFTER_SECONDS = 15 * 60;

// A rewind that failed is tried again later, and fails for good past this many tries: by then the
// failure is not a passing one.
export const MAX_REWIND_ATTEMPTS = 3;
