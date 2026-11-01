import type { SummaryLanguage } from '@archeion/shared';

import type { StoredFile } from '../../domain/nodes/node';

export interface SummaryCache {
	// The summary of the file's current content in that language, or null when there is none yet.
	findCurrent(file: StoredFile, language: SummaryLanguage): Promise<string | null>;
	save(file: StoredFile, language: SummaryLanguage, summary: string): Promise<void>;
}
