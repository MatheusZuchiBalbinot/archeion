import stylistic from '@stylistic/eslint-plugin';
import perfectionist from 'eslint-plugin-perfectionist';
import { builtinRules } from 'eslint/use-at-your-own-risk';
import tseslint from 'typescript-eslint';

// The same rule under a second name, so the selectors the code still breaks warn while the rest refuse.
const archeion = { rules: { 'restricted-syntax-to-fix': builtinRules.get('no-restricted-syntax') } };

// Layout and shape rules oxlint does not have (Prettier never adds braces or blank lines). Correctness is
// oxlint's job (.oxlintrc.json).
export default tseslint.config(
	{ ignores: ['**/dist', '**/coverage', '**/node_modules'] },
	{
		files: ['**/*.{ts,tsx}'],
		languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
		plugins: { '@stylistic': stylistic, perfectionist, archeion },
		linterOptions: { reportUnusedDisableDirectives: 'error' },
		rules: {
			// Every if has braces, early returns included.
			curly: ['error', 'all'],
			// Early return instead of else after a return.
			'no-else-return': ['error', { allowElseIf: false }],
			'no-lonely-if': 'error',
			'no-nested-ternary': 'error',
			// A value compared or switched on comes from a constant (`STATUS.ready`, `NODE_KIND.folder`,
			// `KEY.enter`), never a string typed in place. `typeof` and the empty string are exempt.
			'no-restricted-syntax': [
				'error',
				{
					selector: "BinaryExpression[operator=/^[!=]==$/]:not([left.operator='typeof']) > Literal[raw=/^'[^']/]",
					message: 'Compare with a constant (constants/archeion.ts or @archeion/shared), not a string literal.',
				},
				{
					selector: "SwitchStatement:not([discriminant.operator='typeof']) > SwitchCase > Literal.test[raw=/^'[^']/]",
					message: 'Switch on a constant (constants/archeion.ts or @archeion/shared), not a string literal.',
				},
				{
					selector: "CallExpression[callee.name=/^(eq|ne)$/] > Literal[raw=/^'[^']/]",
					message: 'Compare a column with a constant (NODE_KIND, STATUS), not a string literal.',
				},
			],
			'no-console': 'error',
			'no-warning-comments': ['error', { terms: ['todo', 'fixme', 'hack', 'xxx'], location: 'start' }],
			// One blank line between the blocks of a function: after the
			// declarations, around every block statement, before the return.
			'@stylistic/padding-line-between-statements': [
				'error',
				{ blankLine: 'always', prev: ['const', 'let', 'var'], next: '*' },
				{ blankLine: 'any', prev: ['const', 'let', 'var'], next: ['const', 'let', 'var'] },
				{ blankLine: 'always', prev: '*', next: 'block-like' },
				{ blankLine: 'always', prev: 'block-like', next: '*' },
				{ blankLine: 'always', prev: '*', next: 'return' },
				{ blankLine: 'any', prev: ['import', 'export'], next: ['import', 'export'] },
			],
			// Types first, then what the module exports, then its internals.
			'perfectionist/sort-modules': [
				'error',
				{
					type: 'unsorted',
					groups: [
						['declare-enum', 'export-enum', 'enum'],
						['declare-interface', 'declare-type', 'export-interface', 'export-type'],
						['interface', 'type'],
						// Classes keep their own order: unlike functions they are not
						// hoisted, so one used by another must stay above it.
						['declare-class', 'class', 'export-class'],
						'export-function',
						['declare-function', 'function'],
					],
				},
			],
		},
	},
	{
		// The shape of production code. Warnings where the code still breaks them: each turns into an error once
		// its area is clean. Fixtures, the schema and the seed are data, not logic.
		files: ['apps/*/src/**/*.{ts,tsx}', 'packages/shared/src/**/*.ts'],
		ignores: ['**/*.spec.{ts,tsx}', '**/test/**', '**/infrastructure/database/schema.ts', '**/infrastructure/seed/**'],
		rules: {
			'max-lines': ['warn', { max: 300, skipBlankLines: true, skipComments: true }],
			'max-lines-per-function': ['warn', { max: 30, skipBlankLines: true, skipComments: true }],
			'max-depth': ['warn', 2],
			'max-params': ['warn', 3],
			// oxlint refuses past 15; this asks for a split well before.
			complexity: ['warn', 8],
			'@stylistic/max-len': [
				'warn',
				{
					code: 120,
					tabWidth: 2,
					ignoreUrls: true,
					ignoreStrings: true,
					ignoreTemplateLiterals: true,
					ignoreRegExpLiterals: true,
					// A lint directive carries its reason on the same line.
					ignorePattern: '(oxlint|eslint)-disable',
				},
			],
			'archeion/restricted-syntax-to-fix': [
				'warn',
				{
					selector: 'IfStatement > LogicalExpression.test',
					message: 'Name a compound condition in a boolean (is/has/should/can) before the if.',
				},
			],
		},
	},
	{
		// A terminal report: the tables it prints are its output.
		files: ['apps/api/src/scripts/reportAdoption.ts'],
		rules: { 'no-console': 'off' },
	},
	{
		// The JSX counts as lines: a component is measured by what it decides, not by its markup.
		files: ['apps/web/src/**/*.tsx'],
		ignores: ['**/*.spec.tsx'],
		rules: {
			'max-lines-per-function': ['warn', { max: 120, skipBlankLines: true, skipComments: true }],
			complexity: ['warn', 10],
		},
	},
	{
		// A test checks the value it expects spelled out, independent of the constants under test.
		files: ['**/*.spec.{ts,tsx}', '**/test/**', '**/e2e/**'],
		rules: { 'no-restricted-syntax': 'off' },
	},
);
