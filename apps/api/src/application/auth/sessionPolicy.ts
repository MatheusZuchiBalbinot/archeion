import { SECONDS_PER_HOUR } from '@archeion/shared';

// A session lasts 7 days at most, and ends after 24 hours without use.
export const SESSION_MAX_AGE_SECONDS = 7 * 24 * SECONDS_PER_HOUR;
export const SESSION_IDLE_TIMEOUT_SECONDS = 24 * SECONDS_PER_HOUR;
// Recording every request would write a row per request; once in a while is enough for the idle timeout.
export const SESSION_TOUCH_INTERVAL_SECONDS = 5 * 60;
