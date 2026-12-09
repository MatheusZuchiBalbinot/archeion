import { and, eq, sql } from 'drizzle-orm';

import type { SummaryLanguage } from '@archeion/shared';

import type { SummaryCache } from '../../application/assistant/summaryCache';
import type { StoredFile } from '../../domain/nodes/node';
import type { Database } from './database';
import { fileSummaries } from './schema';

export function createSummaryCache(database: Database): SummaryCache {
	return { findCurrent, save };

	async function findCurrent(file: StoredFile, language: SummaryLanguage): Promise<string | null> {
		const [row] = await database
			.select({ summary: fileSummaries.summary })
			.from(fileSummaries)
			.where(
				and(
					eq(fileSummaries.nodeId, file.id),
					eq(fileSummaries.language, language),
					eq(fileSummaries.storageKey, file.storageKey),
				),
			);

		return row?.summary ?? null;
	}

	async function save(file: StoredFile, language: SummaryLanguage, summary: string): Promise<void> {
		const replacement = {
			target: [fileSummaries.nodeId, fileSummaries.language],
			set: { storageKey: file.storageKey, summary, createdAt: sql`now()` },
		};

		await database
			.insert(fileSummaries)
			.values({ nodeId: file.id, language, storageKey: file.storageKey, summary })
			.onConflictDoUpdate(replacement);
	}
}
