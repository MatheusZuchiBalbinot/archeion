// What time it is, for a use case that reads it: injected, so a test can set the moment.
export type Clock = () => Date;

// The real time, for the composition.
export const systemClock: Clock = () => new Date();
