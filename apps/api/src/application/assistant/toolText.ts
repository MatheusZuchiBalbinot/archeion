import { BYTES_PER_UNIT, NODE_KIND } from '@archeion/shared';

import type { DriveNode } from '../../domain/nodes/node';
import { quoted } from '../ai/modelText';
import type { LocatedEntry, NodeLocation } from '../shared/located';
import { formatInstant } from './formatInstant';

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB'] as const;

// One line per item: what the model needs to name it, find it again and propose a change to it.
export function describeNode(node: DriveNode, timeZone: string): string {
	const changed = formatInstant(node.updatedAt, timeZone);

	if (node.kind === NODE_KIND.folder) {
		return `folder ${quoted(node.name)} (id ${node.id}, changed ${changed})`;
	}

	return `file ${quoted(node.name)} (id ${node.id}, ${formatSize(node.sizeBytes)}, ${node.contentType}, changed ${changed})`;
}

export function describeLocation(location: NodeLocation): string {
	return location.isRoot ? 'My files' : `${quoted(location.name)} (id ${location.id})`;
}

// An item with the folder it sits in, for the lists that cut across folders.
export function describeLocatedEntry(entry: LocatedEntry<unknown>, timeZone: string): string {
	return `${describeNode(entry.node, timeZone)} in ${describeLocation(entry.location)}`;
}

export function formatSize(bytes: number): string {
	let value = bytes;
	let unitIndex = 0;

	while (value >= BYTES_PER_UNIT && unitIndex < BYTE_UNITS.length - 1) {
		value /= BYTES_PER_UNIT;
		unitIndex += 1;
	}

	const digits = unitIndex === 0 ? 0 : 1;

	return `${value.toFixed(digits)} ${BYTE_UNITS[unitIndex] ?? 'B'}`;
}

// The list, or a line saying it is empty, so the model never reads silence as a failure.
export function linesOr(lines: ReadonlyArray<string>, whenEmpty: string): string {
	return lines.length === 0 ? whenEmpty : lines.join('\n');
}
