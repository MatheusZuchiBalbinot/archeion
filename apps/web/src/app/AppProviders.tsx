import type { ReactElement, ReactNode } from 'react';

import ShortcutsProvider from '@/components/shortcuts/ShortcutsProvider';
import SpotlightProvider from '@/features/items/spotlight/SpotlightProvider';
import ItemDragProvider from '@/features/selection/ItemDragProvider';
import UploadsProvider from '@/features/uploads/uploadsProvider/UploadsProvider';
import ViewModeProvider from '@/features/viewMode/ViewModeProvider';

type AppProvidersProps = {
	// Whose session the uploads belong to: signing out, or in as someone else, ends them.
	readonly sessionKey: string | null;
	readonly children: ReactNode;
};

/**
 * Always mounted, so nothing is rebuilt when the session resolves; the spotlight sits outside the
 * uploads, which point out each file they finish.
 */
export default function AppProviders({ sessionKey, children }: AppProvidersProps): ReactElement {
	return (
		<SpotlightProvider>
			<UploadsProvider sessionKey={sessionKey}>
				<ViewModeProvider>
					<ShortcutsProvider>
						<ItemDragProvider>{children}</ItemDragProvider>
					</ShortcutsProvider>
				</ViewModeProvider>
			</UploadsProvider>
		</SpotlightProvider>
	);
}
