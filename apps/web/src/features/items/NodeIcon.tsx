import { File, FileArchive, FileImage, FileSpreadsheet, FileText, Folder, Presentation, type LucideIcon } from 'lucide-react';
import type { ReactElement } from 'react';

import { fileCategoryOf, type FileCategory, type FolderColor } from '@archeion/shared';

type NodeIconProps = {
	readonly kind: 'folder' | 'file';
	readonly name: string;
	readonly size?: number;
	// A folder's own color, when it has one.
	readonly color?: FolderColor | null;
};

const DEFAULT_SIZE = 16;

const FILE_ICONS: Readonly<Record<FileCategory, LucideIcon>> = {
	image: FileImage,
	document: FileText,
	spreadsheet: FileSpreadsheet,
	presentation: Presentation,
	archive: FileArchive,
	other: File,
};

// Decorative: next to it, a folder's name is a link to open it and a file's name ends in its extension.
export default function NodeIcon({ kind, name, size = DEFAULT_SIZE, color = null }: NodeIconProps): ReactElement {
	const category = kind === 'folder' ? 'folder' : fileCategoryOf(name);
	const Icon = category === 'folder' ? Folder : FILE_ICONS[category];

	return (
		<span className="node-icon" data-category={category} data-color={color ?? undefined} aria-hidden="true">
			<Icon size={size} />
		</span>
	);
}
