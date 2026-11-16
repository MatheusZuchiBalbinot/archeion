import { itemTypeSchema, type ItemType } from '@archeion/shared';

/**
 * The kind of item an address names. The address is the person's to edit: anything that is not a
 * known kind means no kind.
 */
export function toItemType(value: string | null): ItemType | null {
	const parsed = itemTypeSchema.safeParse(value);

	return parsed.success ? parsed.data : null;
}
