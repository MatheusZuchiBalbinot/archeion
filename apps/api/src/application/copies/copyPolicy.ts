// A pending copy is released, slot and bytes, past a day: by then the worker stopped for good.
export const COPY_EXPIRES_IN_SECONDS = 24 * 60 * 60;

// A file claimed by a worker that stopped is taken again after this long: a copy in storage takes
// seconds at most.
export const COPY_RECLAIM_AFTER_SECONDS = 5 * 60;
