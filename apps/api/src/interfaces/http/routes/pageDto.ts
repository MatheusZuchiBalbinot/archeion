import type { LocatedNodePage } from '@archeion/shared';

import type { LocatedPage } from '../../../application/shared/locatedPage';
import { toLocatedNodeDto } from '../nodeDto';

export function toPageDto(page: LocatedPage): LocatedNodePage {
	return { items: page.items.map(toLocatedNodeDto), nextCursor: page.nextCursor };
}
