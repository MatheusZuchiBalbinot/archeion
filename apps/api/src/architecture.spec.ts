import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// The folders the code is organized in: a use case's area, a part of the domain, an adapter.
type Module = string;

const SOURCE_DIR = import.meta.dirname;
const IMPORT = /^\s*(?:import|export)\s+(?:type\s+)?(?:[^'"]*?\sfrom\s+)?['"](\.[^'"]+)['"]/gm;
// The cycles that remain on purpose, each only of types: the HTTP layer registers its routes and
// they use its helpers; a stored file names its storage key, and the content check reads a file.
const ACCEPTED_CYCLES: ReadonlyArray<ReadonlyArray<Module>> = [
	['domain/files', 'domain/nodes'],
	['interfaces/http', 'interfaces/http/routes'],
];

function sourceFiles(dir: string): ReadonlyArray<string> {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);

		if (statSync(path).isDirectory()) {
			return name === 'test' ? [] : sourceFiles(path);
		}

		return name.endsWith('.ts') && !name.endsWith('.spec.ts') ? [path] : [];
	});
}

// A file's module: the folder under its layer (`application/trash`), or the layer for a file at its top.
function moduleOf(path: string): Module {
	const parts = relative(SOURCE_DIR, path).split('/');
	const [layer = '', area] = parts;

	if (parts.length <= 2 || area === undefined) {
		return layer;
	}

	return layer === 'interfaces' ? parts.slice(0, -1).join('/') : `${layer}/${area}`;
}

function importsOf(path: string): ReadonlyArray<string> {
	return Array.from(readFileSync(path, 'utf8').matchAll(IMPORT), (match) => resolve(dirname(path), match[1] ?? ''));
}

// Each import of a module into another, by module; an import that stays inside a module is left out.
function moduleGraph(): ReadonlyMap<Module, ReadonlySet<Module>> {
	const graph = new Map<Module, Set<Module>>();

	for (const file of sourceFiles(SOURCE_DIR)) {
		const from = moduleOf(file);
		const targets = graph.get(from) ?? new Set<Module>();

		for (const target of importsOf(file).map(moduleOf)) {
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

describe('the API modules', () => {
	it('depend on one another without cycles, but for the few accepted on purpose', () => {
		const cycles = cyclesOf(moduleGraph());

		expect(cycles.toSorted(byFirstModule)).toEqual(ACCEPTED_CYCLES);
	});
});
