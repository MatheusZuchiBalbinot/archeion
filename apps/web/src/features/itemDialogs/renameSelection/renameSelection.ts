import { fileExtensionOf, NODE_KIND, type NodeDto } from '@archeion/shared';

/**
 * Where the selection of the name field ends when renaming: before a file's extension, so typing
 * replaces the name and keeps the type; at the end for a folder or a file without one.
 */
export function renameSelectionEnd(node: Pick<NodeDto, 'kind' | 'name'>): number {
	const extension = node.kind === NODE_KIND.file ? fileExtensionOf(node.name) : null;

	if (extension === null) {
		return node.name.length;
	}

	return node.name.length - extension.length - 1;
}
