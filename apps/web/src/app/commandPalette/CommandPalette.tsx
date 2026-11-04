import { useQuery } from '@tanstack/react-query';
import {
	Clock,
	Folder,
	FolderClosed,
	HardDrive,
	History,
	Images,
	Keyboard,
	LayoutGrid,
	Link2,
	List,
	Sparkles,
	Star,
	Trash2,
	Wand2,
	type LucideIcon,
} from 'lucide-react';
import { useId, useRef, useState, type ChangeEvent, type KeyboardEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { QUERY_KEYS, type SearchKeyFilters } from '@/api/queryKeys';
import { searchNodes, type SearchFilters } from '@/api/viewsApi';
import { useShortcutsSettings } from '@/components/shortcuts/shortcutsContext';
import Dialog from '@/components/ui/overlays/dialog/Dialog';
import { folderRoute, ROUTES } from '@/constants/routes';
import { useIsAssistantAvailable } from '@/features/session/useIsAssistantAvailable';
import { useViewMode } from '@/features/viewMode/viewMode';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';

import styles from './CommandPalette.module.css';

type CommandPaletteProps = {
	readonly onClose: () => void;
};

type Command = {
	readonly key: string;
	readonly label: string;
	readonly icon: LucideIcon;
	readonly run: () => void;
};

// Typing pauses this long before the folders are asked for.
const SEARCH_DELAY_MS = 200;
// The palette jumps to folders only.
const FOLDER_SEARCH: SearchFilters = { type: 'folder', modifiedSince: null, size: null };
const FOLDER_SEARCH_KEY: SearchKeyFilters = { type: 'folder', modified: null, size: null };
const MIN_SEARCH_LENGTH = 2;
const ICON_SIZE = 16;
const ARROW_STEPS: ReadonlyMap<string, number> = new Map([
	['ArrowDown', 1],
	['ArrowUp', -1],
]);

export default function CommandPalette({ onClose }: CommandPaletteProps): ReactElement {
	const { t } = useTranslation();
	const isAssistantAvailable = useIsAssistantAvailable();
	const navigate = useNavigate();
	const { setViewMode } = useViewMode();
	const { openHelp } = useShortcutsSettings();
	const inputId = useId();
	const listId = useId();
	const listRef = useRef<HTMLUListElement>(null);
	const [text, setText] = useState('');
	const query = useDebouncedValue(text.trim(), SEARCH_DELAY_MS);
	const canSearch = query.length >= MIN_SEARCH_LENGTH;
	const folders = useQuery({
		queryKey: QUERY_KEYS.search(query, FOLDER_SEARCH_KEY),
		queryFn: () => searchNodes(query, FOLDER_SEARCH, null),
		enabled: canSearch,
	});

	function go(path: string): () => void {
		return () => {
			onClose();
			void navigate(path);
		};
	}

	function closeThen(action: () => void): () => void {
		return () => {
			onClose();
			action();
		};
	}

	const assistantCommands: ReadonlyArray<Command> = isAssistantAvailable
		? [{ key: 'assistant', label: t('nav.assistant'), icon: Sparkles, run: go(ROUTES.assistant) }]
		: [];
	const fixed: ReadonlyArray<Command> = [
		{ key: 'home', label: t('folders.rootName'), icon: FolderClosed, run: go(ROUTES.home) },
		{ key: 'recent', label: t('nav.recent'), icon: Clock, run: go(ROUTES.recent) },
		{ key: 'photos', label: t('nav.photos'), icon: Images, run: go(ROUTES.photos) },
		{ key: 'starred', label: t('nav.starred'), icon: Star, run: go(ROUTES.starred) },
		{ key: 'activity', label: t('nav.activity'), icon: History, run: go(ROUTES.activity) },
		...assistantCommands,
		{ key: 'rules', label: t('nav.rules'), icon: Wand2, run: go(ROUTES.rules) },
		{ key: 'shared', label: t('nav.shared'), icon: Link2, run: go(ROUTES.shared) },
		{ key: 'trash', label: t('nav.trash'), icon: Trash2, run: go(ROUTES.trash) },
		{ key: 'storage', label: t('nav.storage'), icon: HardDrive, run: go(ROUTES.storage) },
		{ key: 'list', label: t('layout.viewMode.list'), icon: List, run: closeThen(() => setViewMode('list')) },
		{ key: 'grid', label: t('layout.viewMode.grid'), icon: LayoutGrid, run: closeThen(() => setViewMode('grid')) },
		{ key: 'shortcuts', label: t('shortcuts.title'), icon: Keyboard, run: closeThen(openHelp) },
	];
	const matching = fixed.filter((command) => command.label.toLowerCase().includes(text.trim().toLowerCase()));
	const foundFolders = canSearch && folders.data?.ok === true ? folders.data.data.items : [];
	const folderCommands: ReadonlyArray<Command> = foundFolders.map((item) => ({
		key: item.node.id,
		label: t('palette.openFolder', { name: item.node.name }),
		icon: Folder,
		run: go(folderRoute(item.node.id)),
	}));
	const commands = [...matching, ...folderCommands];

	function handleChange(event: ChangeEvent<HTMLInputElement>): void {
		setText(event.target.value);
	}

	function handleInputKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
		if (event.key === 'Enter') {
			event.preventDefault();
			commands[0]?.run();

			return;
		}

		if (event.key === 'ArrowDown') {
			event.preventDefault();
			listRef.current?.querySelector('button')?.focus();
		}
	}

	function handleListKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
		const buttons = Array.from(listRef.current?.querySelectorAll('button') ?? []);
		const index = buttons.indexOf(event.currentTarget);
		const step = ARROW_STEPS.get(event.key);

		if (step === undefined) {
			return;
		}

		event.preventDefault();

		const target = buttons[index + step];

		if (target === undefined) {
			document.getElementById(inputId)?.focus();

			return;
		}

		target.focus();
	}

	return (
		<Dialog title={t('palette.title')} onClose={onClose}>
			<div className="field">
				<label htmlFor={inputId}>{t('palette.label')}</label>
				<input
					id={inputId}
					type="text"
					autoComplete="off"
					value={text}
					aria-controls={listId}
					onChange={handleChange}
					onKeyDown={handleInputKeyDown}
				/>
			</div>
			<p role="status" className="visually-hidden">
				{t('palette.count', { count: commands.length })}
			</p>
			<ul id={listId} ref={listRef} className={styles.paletteList}>
				{commands.map((command) => (
					<li key={command.key}>
						<button type="button" className="menu-item" onClick={command.run} onKeyDown={handleListKeyDown}>
							<command.icon size={ICON_SIZE} aria-hidden="true" />
							{command.label}
						</button>
					</li>
				))}
			</ul>
			{commands.length === 0 && <p className="muted">{t('palette.empty')}</p>}
		</Dialog>
	);
}
