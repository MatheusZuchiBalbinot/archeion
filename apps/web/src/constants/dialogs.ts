// What a dialog or a panel is open for.

// The busy mark of the collection picker's "new collection" button, beside the ids of the existing ones.
export const NEW_COLLECTION_MARK = 'new';

export const DETAILS_SUBJECT = { item: 'item', selection: 'selection' } as const;

export const DIALOG = {
	album: 'album',
	collect: 'collect',
	color: 'color',
	create: 'create',
	delete: 'delete',
	edit: 'edit',
	empty: 'empty',
	move: 'move',
	preview: 'preview',
	rename: 'rename',
	requestFiles: 'requestFiles',
	rewind: 'rewind',
	share: 'share',
	shareAsAlbum: 'shareAsAlbum',
	shareFolder: 'shareFolder',
	textFile: 'textFile',
	versions: 'versions',
} as const;

export const SHARED_FILE_ACTION = { download: 'download', preview: 'preview' } as const;

// The text files "New" creates, by their extension.
export const TEXT_FILE_FORMAT = { markdown: 'md', text: 'txt' } as const;
