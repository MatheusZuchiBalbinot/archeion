import { useWindowVirtualizer } from '@tanstack/react-virtual';
import { useEffect, useLayoutEffect, useRef, useState, type ReactElement, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';

import { ROW_KIND } from '@/constants/archeion';
import type { DriveItem, ExtraColumn } from '@/features/items/driveItem';
import { useListSelection } from '@/features/selection/selectionContext';
import type { ItemGroup } from '@/features/viewMode/itemGroups/itemGroups';
import nodeTableStyles from '@/styles/modules/nodeTable.module.css';

import GroupCount from './groupCount/GroupCount';
import { NodeRow, NodeTableHead } from './nodeTable/NodeTable';
import type { TableSorting } from './sortableHeader/SortableHeader';
import { groupTitleOf } from './groupTitle';
import { columnCountOf, HEADER_ROWS, useRowFormat } from './nodeTableLayout';

export type VirtualNodeTableProps = {
	readonly caption: string;
	readonly groups: ReadonlyArray<ItemGroup<DriveItem>>;
	readonly extraColumns: ReadonlyArray<ExtraColumn>;
	readonly sorting: TableSorting | null;
	// Set to a function that scrolls an item into view, for the keyboard to reach undrawn rows.
	readonly revealRef: RefObject<((nodeId: string) => void) | null>;
	// Asked as the last rows come near the screen, while there is another page.
	readonly onNearEnd: (() => void) | null;
};

// What the list tells the virtualizer; the rest keeps its defaults.
type VirtualizerOptions = Parameters<typeof useWindowVirtualizer>[0];

type Row =
	| { readonly kind: 'group'; readonly key: string; readonly group: ItemGroup<DriveItem> }
	| { readonly kind: 'item'; readonly key: string; readonly item: DriveItem };

// A list row and a group heading, before they are measured.
const ESTIMATED_ROW_PX = 50;
// Rows drawn past each edge of the screen: scrolling and the arrow keys find them already there.
const OVERSCAN_ROWS = 8;
// How near the end the next page is asked for.
const NEAR_END_ROWS = 10;

/**
 * Only the rows near the screen exist, but it stays one table: group headings are rows of it,
 * spacer rows keep its height, and every row says its place (aria-rowindex, out of aria-rowcount)
 * for screen readers.
 */
export default function VirtualNodeTable({ caption, groups, extraColumns, sorting, revealRef, onNearEnd }: VirtualNodeTableProps): ReactElement {
	const selection = useListSelection();
	const { t } = useTranslation();
	const format = useRowFormat();
	const bodyRef = useRef<HTMLTableSectionElement>(null);
	const rows = rowsOf(groups, t);
	const columnCount = columnCountOf(extraColumns, selection);
	const scrollMargin = useDocumentOffset(bodyRef);
	// oxlint-disable-next-line react/incompatible-library -- the virtualizer hands out new functions on each render; it stays in this component, never passed to a memoized one.
	const virtualizerOptions: VirtualizerOptions = {
		count: rows.length,
		estimateSize: () => ESTIMATED_ROW_PX,
		overscan: OVERSCAN_ROWS,
		scrollMargin,
		getItemKey: (index) => rows[index]?.key ?? index,
	};
	// The virtualizer hands back fresh functions on every scroll by design, so the compiler leaves
	// this component unmemoized; the rows it draws read the virtualizer each render, never a stale copy.
	// oxlint-disable-next-line react/incompatible-library
	const virtualizer = useWindowVirtualizer(virtualizerOptions);
	const virtualRows = virtualizer.getVirtualItems();
	const first = virtualRows[0];
	const last = virtualRows.at(-1);
	const spaceBefore = first === undefined ? 0 : first.start - scrollMargin;
	const spaceAfter = last === undefined ? 0 : virtualizer.getTotalSize() - (last.end - scrollMargin);
	const lastIndex = last?.index ?? 0;

	useLayoutEffect(() => {
		revealRef.current = (nodeId) => {
			const index = rows.findIndex((row) => row.kind === ROW_KIND.item && row.item.node.id === nodeId);

			if (index >= 0) {
				virtualizer.scrollToIndex(index, { align: 'auto' });
			}
		};

		// A list that turns short again draws no virtual rows: nothing is left to call.
		return () => {
			revealRef.current = null;
		};
	});

	useEffect(() => {
		const isNearEnd = lastIndex >= rows.length - NEAR_END_ROWS;

		if (!isNearEnd || onNearEnd === null) {
			return;
		}

		onNearEnd();
	}, [lastIndex, rows.length, onNearEnd]);

	return (
		<table className={nodeTableStyles.nodeTable} aria-rowcount={rows.length + HEADER_ROWS}>
			<caption className="visually-hidden">{caption}</caption>
			<NodeTableHead extraColumns={extraColumns} sorting={sorting} />
			<tbody ref={bodyRef}>
				{spaceBefore > 0 && <SpacerRow height={spaceBefore} />}
				{virtualRows.map((virtualRow) => {
					const row = rows[virtualRow.index];
					const placement = { index: virtualRow.index, ref: virtualizer.measureElement };

					if (row === undefined) {
						return;
					}

					if (row.kind === ROW_KIND.group) {
						return (
							<tr
								key={row.key}
								ref={placement.ref}
								data-index={placement.index}
								aria-rowindex={placement.index + HEADER_ROWS + 1}
								className={nodeTableStyles.groupRow}
							>
								<th colSpan={columnCount} className={nodeTableStyles.groupHeading}>
									{groupTitleOf(row.group.label, t)}
									<GroupCount count={row.group.items.length} />
								</th>
							</tr>
						);
					}

					return <NodeRow key={row.key} item={row.item} extraColumns={extraColumns} format={format} virtualRow={placement} />;
				})}
				{spaceAfter > 0 && <SpacerRow height={spaceAfter} />}
			</tbody>
		</table>
	);
}

// Holds the height of the rows not drawn, so the page scrolls as if they were there.
function SpacerRow({ height }: { readonly height: number }): ReactElement {
	return <tr className={nodeTableStyles.virtualSpacer} aria-hidden="true" style={{ height }} />;
}

// Headings and items in screen order, one row each; an ungrouped list has items only.
function rowsOf(groups: ReadonlyArray<ItemGroup<DriveItem>>, t: Parameters<typeof groupTitleOf>[1]): ReadonlyArray<Row> {
	return groups.flatMap((group) => {
		const heading: ReadonlyArray<Row> = groupTitleOf(group.label, t) === null ? [] : [{ kind: 'group', key: `group:${group.key}`, group }];
		const items: ReadonlyArray<Row> = group.items.map((item) => ({ kind: 'item', key: item.node.id, item }));

		return [...heading, ...items];
	});
}

// Where the element starts on the page: the window virtualizer counts rows from there.
function useDocumentOffset(ref: RefObject<HTMLElement | null>): number {
	const [offset, setOffset] = useState(0);

	useLayoutEffect(() => {
		function measure(): void {
			const element = ref.current;

			if (element === null) {
				return;
			}

			setOffset(element.getBoundingClientRect().top + window.scrollY);
		}

		measure();
		window.addEventListener('resize', measure);

		return () => window.removeEventListener('resize', measure);
	}, [ref]);

	return offset;
}
