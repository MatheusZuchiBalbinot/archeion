// Injected, so a test can set the moment.
export type Clock = () => Date;

export const systemClock: Clock = () => new Date();
