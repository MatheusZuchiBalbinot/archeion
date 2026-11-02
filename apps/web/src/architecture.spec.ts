import { describe, expect, it } from 'vitest';

// The folders the code is organized in: a page, a group of shared components, a layer.
type Module = string;

// Every source file as text, by its path from `src/`.
const SOURCES: Readonly<Record<string, string>> = import.meta.glob(['./**/*.{ts,tsx}', '!./**/*.spec.{ts,tsx}', '!./test/**'], {
	query: '?raw',
	import: 'default',
	eager: true,
});
// Every file under the component and page folders, by path from `src/`: only the names are read.
const UNIT_FILES: ReadonlyArray<string> = Object.keys(import.meta.glob(['./components/**/*', './pages/**/*']));
const IMPORT = /^\s*(?:import|export)\s+(?:type\s+)?(?:[^'"]*?\sfrom\s+)?['"]((?:@\/|\.)[^'"]+)['"]/gm;

// A file's module: the page or the group of components it is in, or the top folder.
function moduleOf(path: string): Module {
	const parts = path.replace(/^\.\//, '').split('/');
	const [top = '', second] = parts;
	const isGrouped = top === 'components' || top === 'pages';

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

// The page each file imports from, by the file it imports: what only one page uses belongs to it.
function pagesUsing(): ReadonlyMap<string, ReadonlySet<Module>> {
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

describe('the web modules', () => {
	it('are all read', () => {
		expect(Object.keys(SOURCES).length).toBeGreaterThan(0);
		expect(Object.values(SOURCES).every((text) => text.length > 0)).toBe(true);
	});

	it('depend on one another without cycles', () => {
		expect(cyclesOf(moduleGraph())).toEqual([]);
	});

	it('keep a subject or a page as folders only, one per component or shared piece', () => {
		const loose = UNIT_FILES.filter((path) => path.split('/').length < 5);

		expect(loose).toEqual([]);
	});

	it('give each folder one component at most, named after it, and its sheet the same name', () => {
		const misnamed = UNIT_FILES.filter((path) => {
			const parts = path.split('/');
			const folder = parts.at(-2) ?? '';
			const file = parts.at(-1) ?? '';
			const isComponent = file.endsWith('.tsx') && !file.endsWith('.spec.tsx');

			return (isComponent || file.endsWith('.css')) && withoutExtension(file) !== folder;
		});

		expect(misnamed).toEqual([]);
	});

	it('leave nothing shared that only one page uses', () => {
		const users = pagesUsing();
		const shared = Object.keys(SOURCES).filter((path) => path.startsWith('./components/') || path.startsWith('./hooks/'));
		const onePage = shared.filter((path) => {
			const using = Array.from(users.get(withoutExtension(path)) ?? []);

			return using.length > 0 && using.every((module) => module === using[0] && module.startsWith('pages/'));
		});

		expect(onePage).toEqual([]);
	});
});
