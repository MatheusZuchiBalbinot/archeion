export const NODE_ENV = { development: 'development', production: 'production', test: 'test' } as const;

export const SETTLED = { fulfilled: 'fulfilled', rejected: 'rejected' } as const;

export const SHUTDOWN_SIGNALS = ['SIGINT', 'SIGTERM'] as const;
export const SHUTDOWN_TIMEOUT_MS = 10_000;
