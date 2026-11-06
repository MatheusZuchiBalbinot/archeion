import { fileExtensionOf, MAX_NODE_NAME_LENGTH, NODE_KIND } from '@archeion/shared';

/**
 * The name tried for the nth copy: `relatório (2).pdf` for a file, the suffix before the
 * extension, and `Fotos (2)` for a folder. The base is shortened when needed so the name stays
 * within the length limit.
 */
export function suffixedName(name: string, kind: 'folder' | 'file', attempt: number): string {
	const extension = kind === NODE_KIND.file ? fileExtensionOf(name) : null;
	const extensionPart = extension === null ? '' : name.slice(name.length - extension.length - 1);
	const suffix = ` (${attempt})`;
	let base = Array.from(name.slice(0, name.length - extensionPart.length));

	while (base.join('').length + suffix.length + extensionPart.length > MAX_NODE_NAME_LENGTH) {
		base = base.slice(0, -1);
	}

	return `${base.join('')}${suffix}${extensionPart}`;
}
