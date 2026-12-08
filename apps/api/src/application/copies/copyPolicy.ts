// A pending copy is released, slot and bytes, past a day: by then the worker stopped for good.
export const COPY_EXPIRES_IN_SECONDS = 24 * 60 * 60;

// A file claimed by a worker that stopped is taken again after this long: a copy in storage takes
// seconds at most.
export const COPY_RECLAIM_AFTER_SECONDS = 5 * 60;

// A file whose claim was abandoned this many times (its worker stopped each time) is given up:
// taking it once more would stop the next worker too.
export const MAX_COPY_ATTEMPTS = 5;
