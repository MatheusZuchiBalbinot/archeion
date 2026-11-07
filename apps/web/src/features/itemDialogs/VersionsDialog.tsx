import type { ReactElement } from 'react';

import type { FileDto } from '@archeion/shared';

import Dialog from '@/components/ui/overlays/dialog/Dialog';
import FileVersionList from '@/features/details/history/fileVersionList/FileVersionList';

type VersionsDialogProps = {
	readonly file: FileDto;
	readonly onClose: () => void;
};

// A file's earlier contents straight from its menu, without opening the details panel: download,
// restore, delete or compare each.
export default function VersionsDialog({ file, onClose }: VersionsDialogProps): ReactElement {
	return (
		<Dialog title={file.name} onClose={onClose}>
			<FileVersionList file={file} />
		</Dialog>
	);
}
