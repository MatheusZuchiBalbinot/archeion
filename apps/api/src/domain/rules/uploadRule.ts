import { fileCategoryOfContentType, type NodeId, type RuleFileType, type RuleId } from '@archeion/shared';

export type UploadRule = {
	readonly id: RuleId;
	readonly nameContains: string;
	readonly fileType: RuleFileType | null;
	readonly destinationId: NodeId;
	readonly isEnabled: boolean;
};

export type RuleTarget = {
	readonly name: string;
	readonly contentType: string;
};

const DIACRITICS = /\p{Diacritic}/gu;

/**
 * The first enabled rule, in the order given, whose words are in the file's name and whose kind
 * is the file's. Case and accents do not count: "nota fiscal" finds "Nota Fiscal Março.pdf" and
 * "NOTA_FISCAL" does not.
 */
export function firstMatchingRule(rules: ReadonlyArray<UploadRule>, file: RuleTarget): UploadRule | null {
	const name = foldedText(file.name);
	const category = fileCategoryOfContentType(file.contentType);

	function isMatch(rule: UploadRule): boolean {
		const hasWords = name.includes(foldedText(rule.nameContains));
		const isOfKind = rule.fileType === null || rule.fileType === category;

		return rule.isEnabled && hasWords && isOfKind;
	}

	return rules.find(isMatch) ?? null;
}

function foldedText(text: string): string {
	return text.normalize('NFD').replace(DIACRITICS, '').toLowerCase();
}
