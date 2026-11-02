import { describe, expect, it } from 'vitest';

// The folders the code is organized in: a page, a group of shared components, a layer.
type Module = string;

// Every source file as text, by its path from `src/`.
const SOURCES: Readonly<Record<string, string>> = import.meta.glob(['./**/*.{ts,tsx}', '!./**/*.spec.{ts,tsx}', '!./test/**'], {
	query: '?raw',
	import: 'default',
	eager: true,
});
const IMPORT = /^\s*(?:import|export)\s+(?:type\s+)?(?:[^'"]*?\sfrom\s+)?['"]((?:@\/|\.)[^'"]+)['"]/gm;
// The one cycle left on purpose, of types only: the API client takes the domain's filters and
// order, and the domain names the API's error codes.
const ACCEPTED_CYCLES: ReadonlyArray<ReadonlyArray<Module>> = [['api', 'domain']];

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

function byFirstModule(left: ReadonlyArray<Module>, right: ReadonlyArray<Module>): number {
	return left.join().localeCompare(right.join());
}

describe('the web modules', () => {
	it('are all read', () => {
		expect(Object.keys(SOURCES).length).toBeGreaterThan(0);
		expect(Object.values(SOURCES).every((text) => text.length > 0)).toBe(true);
	});

	it('depend on one another without cycles, but for the one accepted on purpose', () => {
		expect(cyclesOf(moduleGraph()).toSorted(byFirstModule)).toEqual(ACCEPTED_CYCLES);
	});
});
