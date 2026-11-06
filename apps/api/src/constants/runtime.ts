// The process: the environment it runs in and how a settled promise ended.

export const NODE_ENV = { development: 'development', production: 'production', test: 'test' } as const;

export const SETTLED = { fulfilled: 'fulfilled', rejected: 'rejected' } as const;

// The signals that stop a process, and how long it waits for in-flight work before it gives up.
export const SHUTDOWN_SIGNALS = ['SIGINT', 'SIGTERM'] as const;
export const SHUTDOWN_TIMEOUT_MS = 10_000;
