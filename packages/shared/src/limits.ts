// PLAN.md, seção 2. The API enforces them; the web checks the same numbers before sending.

// Folders and files together, the root folder not counted. Bounds every operation that walks a
// subtree (move, trash, empty trash) and the abuse of a free account.
export const MAX_ITEMS_PER_USER = 10_000;

// Fits one presigned POST; bigger files would need a multipart upload (after the first cut).
export const MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024;

// Pending uploads count from the moment they start, so parallel uploads cannot overshoot it.
export const USER_QUOTA_BYTES = 1024 * 1024 * 1024;
