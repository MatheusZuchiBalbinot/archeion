// Tells a proxy in front (the demo's nginx) to pass each event on as it comes instead of holding it.
export const NO_PROXY_BUFFERING = { 'x-accel-buffering': 'no' } as const;
// The edge ends a response that sends nothing for half a minute or so; a comment line, which every reader skips, keeps
// a quiet one open.
export const KEEP_ALIVE_MS = 15_000;
export const KEEP_ALIVE_COMMENT = ': keep-alive\n\n';
