// Every account's files, pending uploads and kept versions together: past it no new bytes come in, for anyone, until
// some are freed. Fifty full accounts.
export const STORAGE_BUDGET_BYTES = 50_000_000_000;

// `downloadOnly` also takes any other name, kept as bytes to be downloaded.
export const FILE_TYPE_POLICY = { knownOnly: 'knownOnly', downloadOnlyToo: 'downloadOnlyToo' } as const;
