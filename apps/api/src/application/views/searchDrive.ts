import type { LocatedPage } from '../shared/locatedPage';
import type { ProductEvents } from '../shared/productEvents';
import type { SearchNodes, SearchNodesInput } from './searchNodes';

export type SearchDriveDependencies = {
	readonly searchNodes: SearchNodes;
	readonly productEvents: ProductEvents;
};

export type SearchDrive = SearchNodes;

/**
 * A person's search by name from the search page, counted as such: the assistant searches through
 * `searchNodes` itself and is not counted, and a further page is the same search.
 */
export function buildSearchDrive({ searchNodes, productEvents }: SearchDriveDependencies): SearchDrive {
	return async function searchDrive(input: SearchNodesInput): Promise<LocatedPage> {
		const page = await searchNodes(input);

		if (input.cursor === undefined) {
			productEvents.record({ name: 'search_performed', ownerId: input.ownerId, scope: 'name', hasResults: page.items.length > 0 });
		}

		return page;
	};
}
