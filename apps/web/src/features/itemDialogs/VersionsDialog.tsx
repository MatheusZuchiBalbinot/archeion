import type { ReactElement } from 'react';

import type { FileDto } from '@archeion/shared';

import Dialog from '@/components/ui/overlays/dialog/Dialog';
import FileVersionList from '@/features/details/history/fileVersionList/FileVersionList';

type VersionsDialogProps = {
	readonly file: FileDto;
	readonly onClose: () => void;
};

// Straight from the file's menu, without opening the details panel.
export default function VersionsDialog({ file, onClose }: VersionsDialogProps): ReactElement {
	return (
		<Dialog title={file.name} onClose={onClose}>
			<FileVersionList file={file} />
		</Dialog>
	);
}
