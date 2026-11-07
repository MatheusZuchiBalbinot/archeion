import type { LocatedNodePage } from '@archeion/shared';

import type { LocatedPage } from '../../../application/shared/locatedPage';
import { toLocatedNodeDto } from '../nodeDto';

// A page of items, each with the folder it is in, as every list across folders answers it.
export function toPageDto(page: LocatedPage): LocatedNodePage {
	return { items: page.items.map(toLocatedNodeDto), nextCursor: page.nextCursor };
}
