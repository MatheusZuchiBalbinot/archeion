import { describe, expect, it } from 'vitest';

// The folders the code is organized in: a feature, a group of shared components, a layer.
type Module = string;

// Every source file as text, by its path from `src/`.
const SOURCES: Readonly<Record<string, string>> = import.meta.glob(
	['./**/*.{ts,tsx}', '!./**/*.spec.{ts,tsx}', '!./test/**'],
	{
		query: '?raw',
		import: 'default',
		eager: true,
	},
);
// The specs as text, for the checks that also cover them.
const SPEC_SOURCES: Readonly<Record<string, string>> = import.meta.glob(['./**/*.spec.{ts,tsx}'], {
	query: '?raw',
	import: 'default',
	eager: true,
});
// A comment that turns a lint rule off, up to the end of its line; the reason follows ` -- `.
const LINT_DIRECTIVE = /(?:oxlint|eslint)-(?:disable|enable)[^\n]*/g;
const DIRECTIVE_REASON = / -- \S/;
// Every file of the code folders, by path from `src/`: only the names are read. Assets, styles, locales and the test
// helpers keep the layout their tools expect.
const UNIT_FILES: ReadonlyArray<string> = Object.keys(
	import.meta.glob([
		'./components/**/*',
		'./features/**/*',
		'./app/**/*',
		'./api/**/*',
		'./domain/**/*',
		'./hooks/**/*',
		'./lib/**/*',
		'./constants/**/*',
		'./theme/**/*',
	]),
);
// Where a file beside its spec stays loose: the folders whose files are shared plainly, not units with satellites.
const FLAT_FOLDERS = /^\.\/(api|domain|hooks|lib|constants|theme)\//;
const CAMEL_CASE = /^[a-z][a-zA-Z0-9]*$/;
// Past this many entries a folder is split by subject. Uncapped are the lists that grow one subject at a time: the
// product's features, one constants file per subject behind the barrel, and one API client per subject.
const MAX_ENTRIES = 15;
const UNCAPPED_FOLDERS: ReadonlySet<string> = new Set(['./features', './constants', './api', './api/drive']);
const IMPORT = /^\s*(?:import|export)\s+(?:type\s+)?(?:[^'"]*?\sfrom\s+)?['"]((?:@\/|\.)[^'"]+)['"]/gm;

// A file's module: the feature or the group of components it is in, or the top folder.
function moduleOf(path: string): Module {
	const parts = path.replace(/^\.\//, '').split('/');
	const [top = '', second] = parts;
	const isGrouped = top === 'components' || top === 'features';

	if (parts.length === 1) {
		return 'root';
	}

	return isGrouped && second !== undefined && parts.length > 2 ? `${top}/${second}` : top;
}

// Where an import points, as a path from `src/` without its extension.
function targetOf(fromPath: string, specifier: string): string {
	if (specifier.startsWith('@/')) {
		return `./${specifier.slice(2)}`;
	}

	const base = fromPath.split('/').slice(0, -1);

	for (const part of specifier.split('/')) {
		if (part === '..') {
			base.pop();
		} else if (part !== '.') {
			base.push(part);
		}
	}

	return base.join('/');
}

function moduleGraph(): ReadonlyMap<Module, ReadonlySet<Module>> {
	const graph = new Map<Module, Set<Module>>();

	for (const [path, text] of Object.entries(SOURCES)) {
		const from = moduleOf(path);
		const targets = graph.get(from) ?? new Set<Module>();

		for (const match of text.matchAll(IMPORT)) {
			const target = moduleOf(targetOf(path, match[1] ?? ''));

			if (target !== from) {
				targets.add(target);
			}
		}

		graph.set(from, targets);
	}

	return graph;
}

// The modules that reach one another, in groups of two or more (Tarjan's strongly connected components).
function cyclesOf(graph: ReadonlyMap<Module, ReadonlySet<Module>>): ReadonlyArray<ReadonlyArray<Module>> {
	const index = new Map<Module, number>();
	const lowest = new Map<Module, number>();
	const stack: Module[] = [];
	const cycles: Module[][] = [];

	function visit(module: Module): void {
		index.set(module, index.size);
		lowest.set(module, index.get(module) ?? 0);
		stack.push(module);

		for (const target of graph.get(module) ?? []) {
			if (!index.has(target)) {
				visit(target);
				lowest.set(module, Math.min(lowest.get(module) ?? 0, lowest.get(target) ?? 0));
			} else if (stack.includes(target)) {
				lowest.set(module, Math.min(lowest.get(module) ?? 0, index.get(target) ?? 0));
			}
		}

		if (lowest.get(module) !== index.get(module)) {
			return;
		}

		const group = stack.splice(stack.indexOf(module));

		if (group.length > 1) {
			cycles.push(group.toSorted((left, right) => left.localeCompare(right)));
		}
	}

	for (const module of graph.keys()) {
		if (!index.has(module)) {
			visit(module);
		}
	}

	return cycles;
}

function withoutExtension(path: string): string {
	return path.replace(/\.(module\.css|tsx?|css)$/, '');
}

// The modules each file is imported from, by the file: what only one feature uses belongs to it.
function modulesUsing(): ReadonlyMap<string, ReadonlySet<Module>> {
	const users = new Map<string, Set<Module>>();

	for (const [path, text] of Object.entries(SOURCES)) {
		for (const match of text.matchAll(IMPORT)) {
			const target = targetOf(path, match[1] ?? '');
			const using = users.get(target) ?? new Set<Module>();

			using.add(moduleOf(path));
			users.set(target, using);
		}
	}

	return users;
}

// Each folder under the features, the shared components and the frame, with the names directly in it.
function entriesByFolder(): ReadonlyMap<string, ReadonlySet<string>> {
	const entries = new Map<string, Set<string>>();

	for (const path of UNIT_FILES) {
		const parts = path.split('/');

		for (let depth = 2; depth < parts.length; depth += 1) {
			const folder = parts.slice(0, depth).join('/');
			const names = entries.get(folder) ?? new Set<string>();

			names.add(parts[depth] ?? '');
			entries.set(folder, names);
		}
	}

	return entries;
}

function unexplainedDirectivesOf([path, text]: readonly [string, string]): ReadonlyArray<string> {
	const directives = text.match(LINT_DIRECTIVE) ?? [];

	return directives
		.filter((directive) => !DIRECTIVE_REASON.test(directive))
		.map((directive) => `${path}: ${directive}`);
}

describe('the web modules', () => {
	it('are all read', () => {
		expect(Object.keys(SOURCES).length).toBeGreaterThan(0);
		expect(Object.values(SOURCES).every((text) => text.length > 0)).toBe(true);
	});

	it('depend on one another without cycles', () => {
		expect(cyclesOf(moduleGraph())).toEqual([]);
	});

	it('name their folders in camelCase', () => {
		const folders = Array.from(entriesByFolder().keys());

		expect(folders.filter((folder) => !CAMEL_CASE.test(folder.split('/').at(-1) ?? ''))).toEqual([]);
	});

	it('split a folder by subject before it grows past the limit', () => {
		const crowded = Array.from(entriesByFolder()).filter(
			([folder, entries]) => entries.size > MAX_ENTRIES && !UNCAPPED_FOLDERS.has(folder),
		);

		expect(crowded.map(([folder, entries]) => `${folder}: ${String(entries.size)}`)).toEqual([]);
	});

	it('leave a file with nothing beside it loose, not in a folder of its own', () => {
		const lonely = Array.from(entriesByFolder()).filter(
			([folder, entries]) =>
				entries.size === 1 &&
				UNIT_FILES.some(
					(path) => path.startsWith(`${folder}/`) && path.split('/').length === folder.split('/').length + 1,
				),
		);

		expect(lonely.map(([folder]) => folder)).toEqual([]);
	});

	it('give a file with a spec beside it a folder of its own, unless it is a satellite of the folder it is in', () => {
		// A folder's shared sheet (`selection.module.css`) does not make it a unit: only code owns satellites.
		const files = new Set(UNIT_FILES.filter((path) => /\.tsx?$/.test(path)).map(withoutExtension));
		const loose = UNIT_FILES.filter((path) => /\.spec\.tsx?$/.test(path) && !FLAT_FOLDERS.test(path)).filter((spec) => {
			const tested = spec.replace(/\.spec\.tsx?$/, '');
			const folder = tested.split('/').slice(0, -1).join('/');
			const folderName = folder.split('/').at(-1) ?? '';
			const owner = folderName.charAt(0).toUpperCase() + folderName.slice(1);
			const hasOwner = files.has(`${folder}/${folderName}`) || files.has(`${folder}/${owner}`);

			return files.has(tested) && !hasOwner;
		});

		expect(loose).toEqual([]);
	});

	it('leave no folder holding nothing but another folder', () => {
		const files = new Set(UNIT_FILES);
		const wrappers = Array.from(entriesByFolder()).filter(
			([folder, entries]) => entries.size === 1 && !files.has(`${folder}/${Array.from(entries)[0] ?? ''}`),
		);

		expect(wrappers.map(([folder]) => folder)).toEqual([]);
	});

	it('give a component folder one component, named after it, and its sheet the same name', () => {
		const misplaced = UNIT_FILES.filter((path) => {
			const parts = path.split('/');
			const folder = parts.at(-2) ?? '';
			const file = parts.at(-1) ?? '';
			const owner = folder.charAt(0).toUpperCase() + folder.slice(1);
			// The top of an area (the frame's `App.tsx`) is not a component's folder.
			const isComponentFolder = parts.length > 3 && UNIT_FILES.includes(`${parts.slice(0, -1).join('/')}/${owner}.tsx`);
			const isComponent = file.endsWith('.tsx') && !file.endsWith('.spec.tsx');

			// A component's own sheet, or the module its folder's components share.
			if (file.endsWith('.css')) {
				return withoutExtension(file) !== owner && file !== `${folder}.module.css`;
			}

			return isComponentFolder && isComponent && withoutExtension(file) !== owner;
		});

		expect(misplaced).toEqual([]);
	});

	it('keep every client of the API in api/, never in a feature', () => {
		const clients = Object.keys(SOURCES).filter((path) => path.endsWith('Api.ts') && !path.startsWith('./api/'));

		expect(clients).toEqual([]);
	});

	it('leave nothing shared that only one feature uses', () => {
		const users = modulesUsing();
		const shared = Object.keys(SOURCES).filter((path) => /^\.\/(components|hooks|lib|domain)\//.test(path));
		const oneFeature = shared.filter((path) => {
			const using = Array.from(users.get(withoutExtension(path)) ?? []);

			return using.length > 0 && using.every((module) => module === using[0] && module.startsWith('features/'));
		});

		expect(oneFeature).toEqual([]);
	});

	it('say why each lint rule they turn off is off', () => {
		const files = [...Object.entries(SOURCES), ...Object.entries(SPEC_SOURCES)];

		expect(files.flatMap(unexplainedDirectivesOf)).toEqual([]);
	});
});
