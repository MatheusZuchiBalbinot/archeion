import { File, FileArchive, FileImage, FileSpreadsheet, FileText, FileVideo, Folder, Presentation, type LucideIcon } from 'lucide-react';
import type { ReactElement } from 'react';

import { fileCategoryOf, NODE_KIND, type FileCategory, type FolderColor } from '@archeion/shared';

import { ICON_SIZE } from '@/constants/archeion';

type NodeIconProps = {
	readonly kind: 'folder' | 'file';
	readonly name: string;
	readonly size?: number;
	// A folder's own color, when it has one.
	readonly color?: FolderColor | null;
};

const FILE_ICONS: Readonly<Record<FileCategory, LucideIcon>> = {
	image: FileImage,
	video: FileVideo,
	document: FileText,
	spreadsheet: FileSpreadsheet,
	presentation: Presentation,
	archive: FileArchive,
	other: File,
};

// Decorative: next to it, a folder's name is a link to open it and a file's name ends in its extension.
export default function NodeIcon({ kind, name, size = ICON_SIZE.md, color = null }: NodeIconProps): ReactElement {
	const category = kind === NODE_KIND.folder ? 'folder' : fileCategoryOf(name);
	const Icon = category === NODE_KIND.folder ? Folder : FILE_ICONS[category];

	return (
		<span className="node-icon" data-category={category} data-color={color ?? undefined} aria-hidden="true">
			<Icon size={size} />
		</span>
	);
}
