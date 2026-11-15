/**
 * A photo's `takenAt` as the camera's own clock read it. The API sends that clock as if it were
 * UTC (EXIF keeps no zone), so it comes back as a local date with the same day and time: formatting
 * and grouping it in the browser's zone never moves it to another hour or day.
 */
export function cameraClockOf(takenAt: string): Date {
	const clock = new Date(takenAt);

	return new Date(clock.getUTCFullYear(), clock.getUTCMonth(), clock.getUTCDate(), clock.getUTCHours(), clock.getUTCMinutes(), clock.getUTCSeconds());
}
