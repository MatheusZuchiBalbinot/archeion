import { afterEach, describe, expect, it } from 'vitest';

import {
	API_PATHS,
	fillPath,
	MAX_RULES,
	ruleAppliedSchema,
	ruleListSchema,
	ruleMatchesSchema,
	ruleSchema,
	type CreateRuleRequest,
	type RuleDto,
} from '@archeion/shared';

import { createApiActions, errorCodeOf, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, type TestApp } from '../../../test/buildTestApp';
import { SAMPLE_FILES } from '../../../test/sampleFiles';
import { createScriptedAssistant, type ScriptedToolCall } from '../../../test/scriptedAssistantModel';

describe('rules for new files', () => {
	let testApp: TestApp;
	let actions: ApiActions;
	let ana: Person;

	afterEach(async () => {
		await testApp.close();
	});

	async function start(calls: ReadonlyArray<ScriptedToolCall> = []): Promise<() => ReadonlyArray<string>> {
		const assistant = createScriptedAssistant(calls);

		testApp = await buildTestApp({}, assistant.model);
		actions = createApiActions(testApp);
		ana = await actions.signInPerson('ana@example.com');

		return assistant.toolResults;
	}

	async function createRule(request: CreateRuleRequest): Promise<RuleDto> {
		const response = await actions.send(ana, 'POST', API_PATHS.rules, request);

		expect(response.statusCode).toBe(201);

		return ruleSchema.parse(response.json());
	}

	async function listRules(): Promise<ReadonlyArray<RuleDto>> {
		return ruleListSchema.parse((await actions.send(ana, 'GET', API_PATHS.rules)).json()).items;
	}

	it('moves a new file in My files to the folder its rule names, and counts it', async () => {
		await start();
		const finances = await actions.createFolder(ana, ana.rootFolderId, 'Finanças');

		await createRule({ nameContains: 'nota fiscal', fileType: 'document', destinationId: finances.id });

		const uploaded = await actions.uploadFile(ana, ana.rootFolderId, 'Nota Fiscal Março.pdf', SAMPLE_FILES.pdf);

		expect(uploaded.parentId).toBe(finances.id);
		expect(await actions.listNames(ana, finances.id)).toEqual(['file:Nota Fiscal Março.pdf']);
		expect((await listRules())[0]).toMatchObject({
			appliedCount: 1,
			destination: { id: finances.id, name: 'Finanças', isRoot: false },
		});
	});

	it('leaves alone a file sent into a folder on purpose, one of another kind, and any when the rule is off', async () => {
		await start();
		const finances = await actions.createFolder(ana, ana.rootFolderId, 'Finanças');
		const elsewhere = await actions.createFolder(ana, ana.rootFolderId, 'Outra');
		const rule = await createRule({ nameContains: 'nota', fileType: 'document', destinationId: finances.id });

		await actions.uploadFile(ana, elsewhere.id, 'nota.pdf', SAMPLE_FILES.pdf);
		await actions.uploadFile(ana, ana.rootFolderId, 'nota.png', SAMPLE_FILES.png);
		await actions.send(ana, 'PATCH', fillPath(API_PATHS.rule, { ruleId: rule.id }), { isEnabled: false });
		await actions.uploadFile(ana, ana.rootFolderId, 'nota.txt', SAMPLE_FILES.text);

		expect(await actions.listNames(ana, finances.id)).toEqual([]);
		expect(await actions.listNames(ana, elsewhere.id)).toEqual(['file:nota.pdf']);
		expect(await actions.listNames(ana, ana.rootFolderId)).toEqual([
			'folder:Finanças',
			'folder:Outra',
			'file:nota.png',
			'file:nota.txt',
		]);
	});

	it('applies the rules in their order, which the person can change, and edits one keeping its count', async () => {
		await start();
		const bills = await actions.createFolder(ana, ana.rootFolderId, 'Contas');
		const home = await actions.createFolder(ana, ana.rootFolderId, 'Casa');
		const general = await createRule({ nameContains: 'conta', destinationId: bills.id });
		const specific = await createRule({ nameContains: 'conta de luz', destinationId: home.id });

		expect((await actions.uploadFile(ana, ana.rootFolderId, 'conta de luz 1.pdf', SAMPLE_FILES.pdf)).parentId).toBe(
			bills.id,
		);

		const moved = await actions.send(ana, 'POST', fillPath(API_PATHS.ruleMove, { ruleId: specific.id }), {
			direction: 'up',
		});

		expect(moved.statusCode).toBe(200);
		expect((await listRules()).map((rule) => rule.id)).toEqual([specific.id, general.id]);
		expect((await actions.uploadFile(ana, ana.rootFolderId, 'conta de luz 2.pdf', SAMPLE_FILES.pdf)).parentId).toBe(
			home.id,
		);

		const edited = await actions.send(ana, 'PATCH', fillPath(API_PATHS.rule, { ruleId: general.id }), {
			nameContains: 'boleto',
		});

		expect(ruleSchema.parse(edited.json())).toMatchObject({
			nameContains: 'boleto',
			appliedCount: 1,
			destination: { id: bills.id },
		});
	});

	it('counts what a rule would move from My files now, and moves it when asked, leaving a taken name', async () => {
		await start();
		const receipts = await actions.createFolder(ana, ana.rootFolderId, 'Recibos');

		await actions.uploadFile(ana, ana.rootFolderId, 'recibo 1.pdf', SAMPLE_FILES.pdf);
		await actions.uploadFile(ana, ana.rootFolderId, 'Recibo 2.pdf', SAMPLE_FILES.pdf);
		await actions.uploadFile(ana, receipts.id, 'recibo 1.pdf', SAMPLE_FILES.pdf);
		await actions.uploadFile(ana, ana.rootFolderId, 'outro.pdf', SAMPLE_FILES.pdf);

		const count = await actions.send(
			ana,
			'GET',
			`${API_PATHS.ruleMatches}?nameContains=${encodeURIComponent('RECIBO')}`,
		);

		expect(ruleMatchesSchema.parse(count.json())).toEqual({ count: 2 });

		const rule = await createRule({ nameContains: 'recibo', destinationId: receipts.id });
		const applied = ruleAppliedSchema.parse(
			(await actions.send(ana, 'POST', fillPath(API_PATHS.ruleApply, { ruleId: rule.id }))).json(),
		);

		expect(applied.items.map((item) => item.name)).toEqual(['Recibo 2.pdf']);
		expect(applied.skipped).toBe(1);
		expect((await listRules())[0]?.appliedCount).toBe(1);
	});

	it('keeps the file in My files when the destination already has its name', async () => {
		await start();
		const finances = await actions.createFolder(ana, ana.rootFolderId, 'Finanças');

		await actions.uploadFile(ana, finances.id, 'nota.pdf', SAMPLE_FILES.pdf);
		await createRule({ nameContains: 'nota', fileType: null, destinationId: finances.id });

		const uploaded = await actions.uploadFile(ana, ana.rootFolderId, 'nota.pdf', SAMPLE_FILES.pdf);

		expect(uploaded.parentId).toBe(ana.rootFolderId);
	});

	it('stops listing and applying a rule whose folder went to the trash, and is the owner’s alone', async () => {
		await start();
		const bruno = await actions.signInPerson('bruno@example.com');
		const brunos = await actions.createFolder(bruno, bruno.rootFolderId, 'Dele');
		const finances = await actions.createFolder(ana, ana.rootFolderId, 'Finanças');
		const rule = await createRule({ nameContains: 'nota', fileType: null, destinationId: finances.id });

		expect(
			(await actions.send(ana, 'POST', API_PATHS.rules, { nameContains: 'x', destinationId: brunos.id })).statusCode,
		).toBe(404);
		expect((await actions.send(bruno, 'DELETE', fillPath(API_PATHS.rule, { ruleId: rule.id }))).statusCode).toBe(404);

		await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: finances.id }));

		expect(await listRules()).toEqual([]);
		expect((await actions.uploadFile(ana, ana.rootFolderId, 'nota.pdf', SAMPLE_FILES.pdf)).parentId).toBe(
			ana.rootFolderId,
		);
	});

	it('stops at the rules the list shows, leaving out those whose folder is in the trash', async () => {
		await start();
		const finances = await actions.createFolder(ana, ana.rootFolderId, 'Finanças');
		const old = await actions.createFolder(ana, ana.rootFolderId, 'Antiga');
		const fillRules = `insert into upload_rules (owner_id, name_contains, destination_id, position) select $1, 'nota', $2, n from generate_series(1, $3) n`;

		await testApp.database.pool.query(fillRules, [ana.id, finances.id, MAX_RULES - 1]);
		await createRule({ nameContains: 'velha', fileType: null, destinationId: old.id });

		const full = await actions.send(ana, 'POST', API_PATHS.rules, { nameContains: 'x', destinationId: finances.id });

		expect(errorCodeOf(full)).toBe('rule_limit_reached');

		await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: old.id }));

		expect(await listRules()).toHaveLength(MAX_RULES - 1);
		expect(
			(await actions.send(ana, 'POST', API_PATHS.rules, { nameContains: 'x', destinationId: finances.id })).statusCode,
		).toBe(201);
	});

	it('lets the assistant propose a rule, never one that sends files back to My files', async () => {
		const calls: ScriptedToolCall[] = [];
		const toolResults = await start(calls);
		const finances = await actions.createFolder(ana, ana.rootFolderId, 'Finanças');

		calls.push(
			{
				tool: 'propose_rule',
				input: { nameContains: 'boleto', fileType: 'any', destinationId: finances.id, reason: 'Boletos juntos' },
			},
			{
				tool: 'propose_rule',
				input: { nameContains: 'boleto', fileType: 'any', destinationId: ana.rootFolderId, reason: 'x' },
			},
		);

		const turn = await actions.askAssistant(ana, 'Boletos vão para Finanças');

		expect(turn.reply).toMatchObject({
			proposals: [
				{
					kind: 'createRule',
					nameContains: 'boleto',
					fileType: null,
					destination: { id: finances.id, name: 'Finanças', isRoot: false },
				},
			],
		});
		expect(toolResults()[1]).toContain('Not proposed');
		expect(await listRules()).toEqual([]);
	});
});
