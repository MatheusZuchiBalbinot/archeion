// What the whole service may hold, every account's files, pending uploads and kept versions
// together: past it no new bytes come in, for anyone, until some are freed. Fifty full accounts.
export const STORAGE_BUDGET_BYTES = 50_000_000_000;

// Which names an upload may have: only the registry's types, or any other name too, kept as bytes to
// be downloaded.
export const FILE_TYPE_POLICY = { knownOnly: 'knownOnly', downloadOnlyToo: 'downloadOnlyToo' } as const;
