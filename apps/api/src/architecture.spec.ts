import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// The folders the code is organized in: a use case's area, a part of the domain, an adapter.
type Module = string;

const SOURCE_DIR = import.meta.dirname;
const IMPORT = /^\s*(?:import|export)\s+(?:type\s+)?(?:[^'"]*?\sfrom\s+)?['"](\.[^'"]+)['"]/gm;
// A comment that turns a lint rule off, up to the end of its line; the reason follows ` -- `.
const LINT_DIRECTIVE = /(?:oxlint|eslint)-(?:disable|enable)[^\n]*/g;
const DIRECTIVE_REASON = / -- \S/;
const CAMEL_CASE = /^[a-z][a-zA-Z0-9]*$/;
// The one cycle that remains on purpose: the HTTP layer registers its routes, and they use its helpers.
const ACCEPTED_CYCLES: ReadonlyArray<ReadonlyArray<Module>> = [['interfaces/http', 'interfaces/http/routes']];

function sourceFiles(dir: string): ReadonlyArray<string> {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);

		if (statSync(path).isDirectory()) {
			return name === 'test' ? [] : sourceFiles(path);
		}

		return name.endsWith('.ts') && !name.endsWith('.spec.ts') ? [path] : [];
	});
}

// Every file of the API, the specs among them.
function allFiles(dir: string): ReadonlyArray<string> {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);

		return statSync(path).isDirectory() ? allFiles(path) : [path];
	});
}

function unexplainedDirectivesOf(path: string): ReadonlyArray<string> {
	const directives = readFileSync(path, 'utf8').match(LINT_DIRECTIVE) ?? [];

	return directives
		.filter((directive) => !DIRECTIVE_REASON.test(directive))
		.map((directive) => `${relative(SOURCE_DIR, path)}: ${directive}`);
}

// A file's module: the folder under its layer (`application/trash`), or the layer for a file at its top.
function moduleOf(path: string): Module {
	// Without the extension: an import names `./composition`, the file it reaches is `composition.ts`.
	const parts = relative(SOURCE_DIR, path).replace(/\.ts$/, '').split('/');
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

// Sign-in and sessions: only the account area, which ends sessions, uses them among the use cases.
const AUTH_MODULE = 'application/auth';
const AUTH_USERS: ReadonlySet<Module> = new Set(['application/account']);

function isUseCaseReachingAuth(module: Module, targets: ReadonlySet<Module>): boolean {
	return module.startsWith('application/') && !AUTH_USERS.has(module) && targets.has(AUTH_MODULE);
}

function byFirstModule(left: ReadonlyArray<Module>, right: ReadonlyArray<Module>): number {
	return left.join().localeCompare(right.join());
}

function namesUnder(layers: ReadonlyArray<string>): ReadonlySet<string> {
	return new Set(layers.flatMap((layer) => sourceFiles(join(SOURCE_DIR, layer)).map((path) => basename(path))));
}

function foldersOf(dir: string): ReadonlyArray<string> {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);

		return statSync(path).isDirectory() ? [name, ...foldersOf(path)] : [];
	});
}

describe('the API modules', () => {
	it('depend on one another without cycles, but for the one accepted on purpose', () => {
		const cycles = cyclesOf(moduleGraph());

		expect(cycles.toSorted(byFirstModule)).toEqual(ACCEPTED_CYCLES);
	});

	it('keep sign-in to its own area: the security trail is shared, not a part of it', () => {
		const reachingAuth = [...moduleGraph()]
			.filter(([module, targets]) => isUseCaseReachingAuth(module, targets))
			.map(([module]) => module);

		expect(reachingAuth.toSorted()).toEqual([]);
	});

	// A search for a port must not land on its adapter: the adapter's name says the technology (`drizzle…`, `s3…`).
	it('never give an outer file the name of an inner one', () => {
		const inner = namesUnder(['application', 'domain']);
		const shared = [...namesUnder(['infrastructure', 'interfaces', 'composition'])].filter((name) => inner.has(name));

		expect(shared.toSorted()).toEqual([]);
	});

	it('name their folders in camelCase', () => {
		expect(foldersOf(SOURCE_DIR).filter((name) => !CAMEL_CASE.test(name))).toEqual([]);
	});

	it('say why each lint rule they turn off is off', () => {
		const unexplained = allFiles(SOURCE_DIR)
			.filter((path) => path.endsWith('.ts'))
			.flatMap(unexplainedDirectivesOf);

		expect(unexplained).toEqual([]);
	});
});
