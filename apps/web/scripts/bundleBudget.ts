// The JavaScript every page downloads before it draws: the entry script and what index.html
// preloads with it, compressed as the CDN sends it. `pnpm --filter @archeion/web budget`, after
// `pnpm build`; CI fails past the budget.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

// Measured at 215 KB once each language, the folder page and the preview loaded on demand; the margin
// lets a small change through and stops a library pulled into every page by accident.
const INITIAL_JS_BUDGET_KB = 225;
// Each file is a request before the first paint: over HTTP/1.1 they queue six at a time. 12 is the
// bundler's own groups and the entry with room to spare; past it, a module the first page runs has
// been cut into a chunk of its own again.
const INITIAL_FILES_BUDGET = 12;
const BYTES_PER_KB = 1024;
const DIST = join(import.meta.dirname, '..', 'dist');
const INITIAL_SCRIPT = /<(?:script|link)[^>]+(?:src|href)="\/(assets\/[^"]+\.js)"/g;

const html = readFileSync(join(DIST, 'index.html'), 'utf8');
const scripts = Array.from(html.matchAll(INITIAL_SCRIPT), (match) => match[1] ?? '');
const gzippedBytes = scripts.reduce((total, script) => total + gzipSync(readFileSync(join(DIST, script))).length, 0);
const gzippedKb = gzippedBytes / BYTES_PER_KB;
const summary = `Initial JavaScript: ${gzippedKb.toFixed(1)} KB gzip in ${String(scripts.length)} files (budget ${String(INITIAL_JS_BUDGET_KB)} KB in ${String(INITIAL_FILES_BUDGET)} files)`;
const isOverBudget = gzippedKb > INITIAL_JS_BUDGET_KB || scripts.length > INITIAL_FILES_BUDGET;

if (isOverBudget) {
	process.stderr.write(`${summary}: over the budget. Load the new code on demand, or raise the budget on purpose.\n`);
	process.exit(1);
}

process.stdout.write(`${summary}\n`);
