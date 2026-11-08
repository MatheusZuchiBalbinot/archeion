// The API enforces them; the web checks the same numbers before sending.

// Folders and files together, the root folder not counted. Bounds every operation that walks a
// subtree (move, trash, empty trash) and the abuse of a free account.
export const MAX_ITEMS_PER_USER = 10_000;

// Fits one presigned POST; bigger files would need a multipart upload.
// Decimal, as the web writes sizes (MB, GB): the limit reads as a round number.
export const MAX_FILE_SIZE_BYTES = 100_000_000;

// Pending uploads count from the moment they start, so parallel uploads cannot overshoot it.
export const USER_QUOTA_BYTES = 1_000_000_000;

// What sits in the trash longer than this is deleted for good, as the known drives do.
export const TRASH_RETENTION_DAYS = 30;

// The most items one request moves, sends to the trash or brings back at once: a page of a list.
export const MAX_BULK_ITEMS = 100;

// The most items, subfolders and files together, one folder's copy takes: a copy is made in one
// transaction and its files copied one by one in storage.
export const MAX_FOLDER_COPY_ITEMS = 1000;

// Earlier contents kept per file; a new one past this drops the oldest. They count toward the
// quota, as they take space in storage.
export const MAX_FILE_VERSIONS = 10;

// Requests to the model a person may make in a day, assistant turns, summaries and document fields
// together: each one costs money, and the limiters per minute alone let a whole day of them through.
export const MAX_AI_REQUESTS_PER_DAY = 100;
// A ceiling on what those requests cost, input and output tokens together: a turn that reads many
// files over several rounds costs many times a short one. Past it, the requests left wait a day.
export const MAX_AI_TOKENS_PER_DAY = 3_000_000;
