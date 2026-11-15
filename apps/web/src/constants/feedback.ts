// How a message, an error page or a warning reads.

export const ALLOWANCE_LEVEL = { nearlySpent: 'nearlySpent', plenty: 'plenty', spent: 'spent' } as const;

export const FAILURE_DISPLAY = { custom: 'custom', inline: 'inline', toast: 'toast' } as const;

export const ROUTE_ERROR_KIND = { newVersion: 'newVersion', notFound: 'notFound', offline: 'offline', unexpected: 'unexpected' } as const;

export const TONE = { alert: 'alert', error: 'error', success: 'success' } as const;
