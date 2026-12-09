import type { Notification } from './notifications';

// Split into what happened since the last digest and what asks for something soon.
export type ActivityDigest = {
	readonly to: string;
	readonly since: Date;
	readonly happened: ReadonlyArray<Notification>;
	readonly upcoming: ReadonlyArray<Notification>;
};

/** The adapter owns the wording and the language, as a provider's template does. */
export interface EmailSender {
	sendActivityDigest(digest: ActivityDigest): Promise<void>;
}
