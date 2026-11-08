import { useQuery } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import {
	ArrowUp,
	FilePen,
	FileText,
	Folder,
	FolderClosed,
	FolderPlus,
	FolderUp,
	Keyboard,
	LayoutGrid,
	List,
	Moon,
	ShieldCheck,
	Sun,
	SunMoon,
	Upload,
	type LucideIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { NODE_KIND, type LocatedNode } from '@archeion/shared';

import { nameSearchQuery } from '@/api/drive/viewsApi';
import { useShortcutsSettings } from '@/components/shortcuts/shortcutsContext';
import { folderPreviewRoute, folderRoute, ROUTES, TEXT_FILE_FORMAT } from '@/constants/archeion';
import { useNewActions } from '@/features/items/newActionsContext';
import { useViewMode } from '@/features/viewMode/viewMode';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { foldText } from '@/lib/foldText';
import { applyTheme, storeTheme, type ThemeChoice } from '@/theme/theme';

import { useNavDestinations } from '../sidebar/nav/navDestinations';

export type Command = {
	readonly key: string;
	readonly label: string;
	readonly icon: LucideIcon;
	readonly run: () => void;
};

type CommandInput = {
	readonly onClose: () => void;
	readonly t: TFunction;
};

// Typing pauses this long before the names are asked for.
const SEARCH_DELAY_MS = 200;
const MIN_SEARCH_LENGTH = 2;

/**
 * What the palette offers for the typed text: the sidebar's pages and the account, the actions of
 * "New" and of the view, then the folders and files whose name matches. Accents and case do not
 * count, as in the search.
 */
export function usePaletteCommands(text: string, onClose: () => void): ReadonlyArray<Command> {
	const { t } = useTranslation();
	const input: CommandInput = { onClose, t };
	const fixed = [...useDestinationCommands(input), ...useActionCommands(input)];
	const typed = foldText(text.trim());
	const matching = fixed.filter((command) => foldText(command.label).includes(typed));

	return [...matching, ...useNameCommands(text, input)];
}

function useDestinationCommands({ onClose, t }: CommandInput): ReadonlyArray<Command> {
	const navigate = useNavigate();
	const { library, tools, apart } = useNavDestinations();

	function go(path: string): () => void {
		return () => {
			onClose();
			void navigate(path);
		};
	}

	const pages = [...library, ...tools, ...apart].map((entry) => ({ key: entry.to, label: entry.label, icon: entry.icon, run: go(entry.to) }));

	return [
		{ key: 'home', label: t('folders.rootName'), icon: FolderClosed, run: go(ROUTES.home) },
		...pages,
		{ key: 'account', label: t('account.title'), icon: ShieldCheck, run: go(ROUTES.account) },
	];
}

function useActionCommands({ onClose, t }: CommandInput): ReadonlyArray<Command> {
	const navigate = useNavigate();
	const newActions = useNewActions();
	const { setViewMode } = useViewMode();
	const { openHelp } = useShortcutsSettings();
	const parentId = newActions?.parentId ?? null;

	function closeThen(action: () => void): () => void {
		return () => {
			onClose();
			action();
		};
	}

	function pickTheme(choice: ThemeChoice): () => void {
		return closeThen(() => {
			applyTheme(choice);
			storeTheme(choice);
		});
	}

	const creating: ReadonlyArray<Command> =
		newActions === null
			? []
			: [
					{ key: 'newFolder', label: t('palette.actions.newFolder'), icon: FolderPlus, run: closeThen(newActions.createFolder) },
					// Still inside the key press or click, so the browser lets the picker open.
					{ key: 'upload', label: t('palette.actions.upload'), icon: Upload, run: closeThen(newActions.chooseFiles) },
					{ key: 'uploadFolder', label: t('palette.actions.uploadFolder'), icon: FolderUp, run: closeThen(newActions.chooseFolder) },
					{
						key: 'newText',
						label: t('palette.actions.newText'),
						icon: FileText,
						run: closeThen(() => newActions.createTextFile(TEXT_FILE_FORMAT.text)),
					},
					{
						key: 'newNote',
						label: t('palette.actions.newNote'),
						icon: FilePen,
						run: closeThen(() => newActions.createTextFile(TEXT_FILE_FORMAT.markdown)),
					},
				];
	const goingUp: ReadonlyArray<Command> =
		parentId === null
			? []
			: [{ key: 'up', label: t('palette.actions.up'), icon: ArrowUp, run: closeThen(() => void navigate(folderRoute(parentId))) }];

	return [
		...creating,
		...goingUp,
		{ key: 'list', label: t('layout.viewMode.list'), icon: List, run: closeThen(() => setViewMode('list')) },
		{ key: 'grid', label: t('layout.viewMode.grid'), icon: LayoutGrid, run: closeThen(() => setViewMode('grid')) },
		{ key: 'themeLight', label: t('palette.actions.theme', { choice: t('theme.choices.light') }), icon: Sun, run: pickTheme('light') },
		{ key: 'themeDark', label: t('palette.actions.theme', { choice: t('theme.choices.dark') }), icon: Moon, run: pickTheme('dark') },
		{ key: 'themeSystem', label: t('palette.actions.theme', { choice: t('theme.choices.system') }), icon: SunMoon, run: pickTheme('system') },
		{ key: 'shortcuts', label: t('shortcuts.title'), icon: Keyboard, run: closeThen(openHelp) },
	];
}

function useNameCommands(text: string, { onClose, t }: CommandInput): ReadonlyArray<Command> {
	const navigate = useNavigate();
	const query = useDebouncedValue(text.trim(), SEARCH_DELAY_MS);
	const canSearch = query.length >= MIN_SEARCH_LENGTH;
	const found = useQuery({ ...nameSearchQuery(query), enabled: canSearch });
	const items = canSearch && found.data?.ok === true ? found.data.data.items : [];

	function open(item: LocatedNode): () => void {
		const { node } = item;
		const path = node.kind === NODE_KIND.folder || node.parentId === null ? folderRoute(node.id) : folderPreviewRoute(node.parentId, node.id, false);

		return () => {
			onClose();
			void navigate(path);
		};
	}

	return items.map((item) => ({
		key: item.node.id,
		label: t(item.node.kind === NODE_KIND.folder ? 'palette.openFolder' : 'palette.openFile', { name: item.node.name }),
		icon: item.node.kind === NODE_KIND.folder ? Folder : FileText,
		run: open(item),
	}));
}
