'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const orch = require('../scripts/lib/orchestrator');
const report = require('../scripts/lib/report');
const engines = require('../scripts/lib/engines');
const {orchestrate, parseArgs} = require('../scripts/lib/orchestrate-cli');
const {verdict, accept} = require('../scripts/lib/acceptance');

const root = path.resolve(__dirname, '..');
const contract = orch.loadContract(root);
const {roles, schema} = contract;
const sha = file => crypto.createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex');
const artifactOf = file => ({path: path.join(root, file), relative: file, name: path.basename(file), sha256: sha(file), size: fs.statSync(path.join(root, file)).size});

function golden(id) {
  const fixture = JSON.parse(fs.readFileSync(path.join(root, 'tests', 'fixtures', 'roles', `${id}.json`), 'utf8'));
  const artifact = fixture.artifact ? artifactOf(fixture.artifact) : null;
  const text = JSON.stringify(fixture.report).replaceAll('"@artifact"', JSON.stringify(artifact?.sha256 || ''));
  return {fixture, artifact, report: JSON.parse(text)};
}

const finding = (claim, evidence) => ({claim, evidence});
const make = (role, overrides = {}) => ({role, question: 'q', status: 'done', hypotheses: [], gaps: [], confidence: 'high',
  findings: [finding(`${role} achou algo`, [{source: 'tests/fixtures/native/fixture_native.c', line: 2, address: '0x1000', sha256: 'a'.repeat(64), command: 'x'}])], ...overrides});

test('roteamento por gatilhos no início de palavra, supervisor só com mais de um especialista', () => {
  assert.deepEqual(orch.route('analisar a função do binário', roles), ['knowledge', 'reverse']);
  assert.ok(!orch.route('analisar a função do binário', roles).includes('shaders'), '"isa" não casa "analisar"');
  assert.deepEqual(orch.route('crash ao compilar shader', roles, {knowledge: false}).sort(), ['debug', 'recompile', 'shaders', 'supervisor'].sort());
  assert.deepEqual(orch.route('qualquer coisa', roles, {diff: true}), ['knowledge', 'review']);
  assert.ok(orch.route('crash shader fps build binário', roles, {maxThreads: 3}).filter(id => roles.get(id).phase === 'analysis').length <= 3);
  assert.throws(() => orch.route('algo genérico', roles), /nenhum papel/);
  assert.deepEqual(orch.route('x', roles, {explicit: ['reverse', 'reverse']}), ['reverse']);
  assert.throws(() => orch.route('x', roles, {explicit: ['hacker']}), /desconhecido/);
});

test('cada papel tem fixture de aceite e relatório-ouro válido contra o contrato', () => {
  const files = fs.readdirSync(path.join(root, 'tests', 'fixtures', 'roles')).filter(name => name.endsWith('.json')).map(name => name.slice(0, -5)).sort();
  assert.deepEqual(files, [...roles.keys()].sort());
  for (const id of files) {
    const {fixture, artifact, report: gold} = golden(id);
    const role = roles.get(id);
    assert.ok(fixture.question && fixture.accept.status.length, id);
    assert.equal(gold.question, fixture.question, id);
    const {errors} = report.validateReport({schema, role, artifact, report: gold});
    assert.deepEqual(errors, [], id);
    // Sem o campo exigido pelo papel o relatório é recusado.
    for (const requirement of role.evidence) {
      const stripped = structuredClone(gold);
      for (const item of stripped.findings.flatMap(f => f.evidence)) for (const key of requirement.split('|')) delete item[key];
      for (const item of stripped.findings.flatMap(f => f.evidence)) if (!item.source) item.source = 'x';
      assert.notDeepEqual(report.validateReport({schema, role, artifact, report: stripped}).errors, [], `${id} sem ${requirement}`);
    }
  }
});

test('relatório recusado: papel errado, hash divergente do artefato, done sem findings, JSON ausente', () => {
  const {artifact, report: gold} = golden('reverse');
  const role = roles.get('reverse');
  assert.match(report.validateReport({schema, role, artifact, report: {...gold, role: 'debug'}}).errors.join(), /diferente/);
  const wrong = structuredClone(gold); wrong.findings[0].evidence[0].sha256 = 'b'.repeat(64);
  assert.match(report.validateReport({schema, role, artifact, report: wrong}).errors.join(), /diverge/);
  assert.match(report.validateReport({schema, role, artifact, report: {...gold, findings: []}}).errors.join(), /sem findings/);
  assert.deepEqual(report.validateReport({schema, role, artifact, report: null}).errors, ['relatório JSON ausente']);
  assert.deepEqual(report.validateReport({schema, role, artifact, report: {...gold, status: 'blocked', findings: [], gaps: ['REA ausente']}}).errors, []);
});

test('extração do JSON final e schema estrito para o Codex', () => {
  assert.deepEqual(report.extractJson('texto\n```json\n{"a":1}\n```\nmais'), {a: 1});
  assert.deepEqual(report.extractJson('fim {"a":{"b":2}}'), {a: {b: 2}});
  assert.equal(report.extractJson('sem json'), null);
  const strict = report.strictSchema(schema);
  assert.equal(strict.$schema, undefined);
  const evidence = strict.properties.findings.items.properties.evidence.items;
  assert.deepEqual(evidence.required.sort(), ['address', 'command', 'line', 'sha256', 'source']);
  assert.deepEqual(evidence.properties.line.type, ['integer', 'null']);
  assert.equal(evidence.additionalProperties, false);
  const {report: gold, artifact} = golden('reverse');
  gold.findings[0].evidence[0].line = null;
  assert.deepEqual(report.validateReport({schema, role: roles.get('reverse'), artifact, report: gold}).errors, []);
});

function fakeExecutor(responses, log) {
  let active = 0;
  return async (task, prompt) => {
    active++; log.maxActive = Math.max(log.maxActive || 0, active);
    log.calls.push({task: task.id, prompt});
    await new Promise(resolve => setTimeout(resolve, 5));
    active--;
    const queue = responses[task.role];
    const next = Array.isArray(queue) ? queue.shift() : queue;
    return typeof next === 'function' ? next(task, prompt) : next;
  };
}

function mission(roleIds, limits = {}, extra = {}) {
  return orch.createMission({request: 'Qual o RVA de fixture_add?', roleIds, roles, engine: 'fake', limits: {...contract.limits, ...limits}, ...extra});
}

test('missão: contexto antes dos especialistas, paralelismo limitado, evidência passada adiante e síntese', async () => {
  const m = mission(['supervisor', 'reverse', 'debug', 'shaders', 'knowledge'], {maxThreads: 2});
  assert.deepEqual(m.tasks.map(t => t.role), ['knowledge', 'reverse', 'debug', 'shaders', 'supervisor']);
  const log = {calls: []};
  const summary = await orch.runMission(m, {roles, schema, schemaPath: contract.schemaPath, execute: fakeExecutor({
    knowledge: {report: make('knowledge', {findings: [finding('memória: fixture própria', [{source: 'memory/knowledge.jsonl', line: 7}])]}), turns: 2},
    reverse: {report: make('reverse'), turns: 5, costUsd: 0.1},
    debug: {report: make('debug', {findings: [finding('fixture_add soma', [{source: 'tests/fixtures/native/fixture.cs', line: 1}])]}), turns: 3},
    shaders: {report: make('shaders', {status: 'blocked', findings: [], gaps: ['RGA ausente']}), turns: 1},
    supervisor: (task, prompt) => ({report: make('supervisor', {findings: [finding('síntese', [{source: 'tests/fixtures/native/fixture_native.c', line: 2}])]}), turns: 2}),
  }, log)});
  assert.equal(log.calls[0].task, 't1-knowledge');
  assert.equal(log.calls.at(-1).task, 't5-supervisor');
  assert.ok(log.maxActive <= 2);
  const reversePrompt = log.calls.find(c => c.task === 't2-reverse').prompt;
  assert.match(reversePrompt, /memória: fixture própria/, 'evidência do knowledge chega ao especialista');
  assert.match(reversePrompt, /"role": "reverse"/);
  assert.match(reversePrompt, /não recalcule no shell/);
  const synthesisPrompt = log.calls.at(-1).prompt;
  assert.match(synthesisPrompt, /RGA ausente/);
  assert.match(synthesisPrompt, /fixture_add soma/);
  assert.equal(summary.status, 'partial');
  assert.equal(summary.turnsUsed, 13);
  assert.equal(summary.costUsd, 0.1);
  assert.equal(summary.facts.length, 4);
  assert.ok(summary.gaps.some(g => /shaders: RGA ausente/.test(g)));
  assert.equal(summary.synthesis.role, 'supervisor');
});

test('relatório inválido ou sem evidência ganha nova rodada com as lacunas; depois para', async () => {
  const m = mission(['reverse', 'debug']);
  const log = {calls: []};
  const summary = await orch.runMission(m, {roles, schema, schemaPath: contract.schemaPath, execute: fakeExecutor({
    reverse: [{report: {role: 'reverse'}}, {report: make('reverse')}],
    debug: [{report: make('debug', {status: 'insufficient-evidence', findings: [], gaps: ['falta stack']})},
      {report: make('debug', {status: 'insufficient-evidence', findings: [], gaps: ['ainda falta stack']})}],
  }, log)});
  const byRole = Object.fromEntries(summary.tasks.map(t => [t.role, t]));
  assert.equal(byRole.reverse.status, 'done');
  assert.equal(byRole.reverse.attempts, 2);
  assert.equal(byRole.debug.status, 'insufficient-evidence');
  assert.equal(byRole.debug.attempts, 2);
  assert.match(log.calls.filter(c => c.task === 't2-debug')[1].prompt, /falta stack/);
  assert.match(log.calls.filter(c => c.task === 't1-reverse')[1].prompt, /ausente/);
});

test('erro do motor vira invalid após as tentativas; orçamento esgotado pula o restante', async () => {
  const failing = mission(['reverse']);
  const s1 = await orch.runMission(failing, {roles, schema, schemaPath: contract.schemaPath, execute: async () => { throw Error('claude ausente'); }});
  assert.equal(s1.tasks[0].status, 'invalid');
  assert.match(s1.tasks[0].reason, /claude ausente/);
  assert.equal(s1.status, 'blocked');

  const tight = mission(['knowledge', 'reverse', 'debug'], {maxTotalTurns: 10});
  const s2 = await orch.runMission(tight, {roles, schema, schemaPath: contract.schemaPath, execute: fakeExecutor({
    knowledge: {report: make('knowledge', {findings: [finding('x', [{source: 'm', line: 1}])]})}, // sem turns: conta o maxTurns (20)
  }, {calls: []})});
  assert.equal(s2.status, 'budget-exhausted');
  assert.deepEqual(s2.tasks.filter(t => t.status === 'skipped').map(t => t.role).sort(), ['debug', 'reverse']);
});

test('síntese pulada sem relatório aceito; sobreposições só entre especialistas e sem arbitragem extra', async () => {
  const empty = mission(['reverse', 'supervisor']);
  const s1 = await orch.runMission(empty, {roles, schema, schemaPath: contract.schemaPath, execute: fakeExecutor({
    reverse: {report: make('reverse', {status: 'blocked', findings: [], gaps: ['REA ausente']})},
  }, {calls: []})});
  assert.equal(s1.tasks.find(t => t.role === 'supervisor').status, 'skipped');

  const split = mission(['knowledge', 'reverse', 'debug']);
  const log = {calls: []};
  const s2 = await orch.runMission(split, {roles, schema, schemaPath: contract.schemaPath, execute: fakeExecutor({
    knowledge: {report: make('knowledge', {findings: [finding('registro antigo sobre a linha 2', [{source: 'fixture_native.c', line: 2}])]})},
    reverse: {report: make('reverse', {findings: [finding('fixture_add soma', [{source: 'fixture_native.c', line: 2, sha256: 'a'.repeat(64)}])]})},
    debug: {report: make('debug', {findings: [finding('fixture_add retorna a + b', [{source: 'fixture_native.c', line: 2}])]})},
  }, log)});
  assert.equal(s2.overlaps.length, 1, 'knowledge (contexto) não entra');
  assert.deepEqual(s2.overlaps[0].claims.map(c => c.role).sort(), ['debug', 'reverse']);
  assert.ok(!s2.tasks.some(t => t.role === 'supervisor'), 'sobreposição não aciona supervisor');
  assert.equal(s2.status, 'complete');
  assert.equal(s2.divergences, undefined);

  const withSupervisor = mission(['reverse', 'debug', 'supervisor']);
  const log3 = {calls: []};
  await orch.runMission(withSupervisor, {roles, schema, schemaPath: contract.schemaPath, execute: fakeExecutor({
    reverse: {report: make('reverse', {findings: [finding('fixture_add soma', [{source: 'fixture_native.c', line: 2}])]})},
    debug: {report: make('debug', {findings: [finding('fixture_add retorna a + b', [{source: 'fixture_native.c', line: 2}])]})},
    supervisor: {report: make('supervisor')},
  }, log3)});
  assert.match(log3.calls.at(-1).prompt, /"overlaps"[\s\S]*fixture_add retorna a \+ b/);
  assert.match(log3.calls.at(-1).prompt, /compatíveis/);
});

test('motor Claude Code: comando por papel e leitura de structured_output', () => {
  const env = {AIRE_CLAUDE_CONFIG_DIR: path.join(os.tmpdir(), 'aire-claude-test'), PATH: ''};
  assert.throws(() => engines.claudeEngine({root, executable: 'claude', node: '/node', env, autonomy: 'full', mcpProfile: 'full', catalog: 'full', schema}), /safe e work/);
  const engine = engines.claudeEngine({root, executable: 'claude', node: '/node', env, autonomy: 'safe', mcpProfile: 'full', catalog: 'full', schema});
  const task = mission(['reverse']).tasks[0];
  const command = engine.command(task, 'prompt', roles.get('reverse'));
  const at = flag => command.args[command.args.indexOf(flag) + 1];
  assert.equal(at('--agent'), 'aire-reverse');
  assert.equal(at('--max-turns'), '40');
  assert.equal(at('--permission-mode'), 'plan');
  assert.equal(JSON.parse(at('--json-schema')).$schema, undefined);
  assert.ok(command.args.includes('--strict-mcp-config') && command.args.includes('-p'));
  assert.equal(command.input, 'prompt');
  const gold = golden('reverse').report;
  const parsed = engine.parse({code: 0, stdout: JSON.stringify({type: 'result', subtype: 'success', num_turns: 4, total_cost_usd: 0.02, structured_output: gold})});
  assert.deepEqual([parsed.report, parsed.turns, parsed.costUsd], [gold, 4, 0.02]);
  assert.deepEqual(engine.parse({code: 0, stdout: JSON.stringify({result: 'ok\n```json\n' + JSON.stringify(gold) + '\n```'})}).report, gold);
  assert.match(engine.parse({code: 1, stdout: 'Error: not logged in'}).error, /não é JSON/);
  assert.match(engine.parse({code: 0, stdout: JSON.stringify({subtype: 'error_max_turns', result: ''})}).error, /error_max_turns/);
  const denied = engine.parse({code: 0, stdout: JSON.stringify({result: '', permission_denials: [
    {tool_name: 'mcp__rea__disassemble', tool_input: {}}, {tool_name: 'Bash', tool_input: {command: 'node -e 1'}}, {tool_name: 'Bash', tool_input: {command: 'node -e 1'}}]})});
  assert.deepEqual(denied.permissionDenials, ['mcp__rea__disassemble', 'Bash(node -e 1)']);
  // Pré-aprovação específica só para papéis com headless.allow; nada de shell geral.
  assert.ok(!engine.command(task, 'p', roles.get('review')).args.includes('--allowedTools'), 'papel sem headless.allow não ganha regra');
  const shaders = engine.command(task, 'p', roles.get('shaders')).args;
  assert.deepEqual(shaders.slice(shaders.indexOf('--allowedTools') + 1), roles.get('shaders').headless.allow);
  for (const role of roles.values()) for (const rule of role.headless?.allow || []) {
    assert.match(rule, /^(Bash|PowerShell)\([a-z]+ [^*]*\*?\)$|^mcp__[a-z_]+__[a-z_]+$/, `${role.id}: ${rule}`);
    assert.ok(!/^(Bash|PowerShell)\((\*|node \*|cmd|powershell|pwsh|bash)/.test(rule), `${role.id}: regra ampla demais ${rule}`);
    // Ferramentas REA que executam programa externo ou alteram a análise ficam de fora.
    assert.ok(!/__(inspect_with_objdump|annotate_|define_|rename_|set_|patch|write|debug_|run_|start_|launch)/.test(rule), `${role.id}: ${rule}`);
    if (rule.startsWith('mcp__')) assert.ok(role.mcp.includes(rule.split('__')[1]), `${role.id}: MCP ${rule} fora do contrato`);
  }
  const debug = engine.command(task, 'p', roles.get('debug')).args;
  assert.ok(debug.includes('mcp__rea__procedure_assembly') && !debug.includes('mcp__rea__inspect_with_objdump'));
});

test('motor Claude Code isolado: --restricted, ferramentas do papel e definição via --agents com skills embutidas', () => {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aire-iso-'));
  try {
    const env = {AIRE_CLAUDE_CONFIG_DIR: path.join(workDir, 'state'), PATH: ''};
    assert.throws(() => engines.claudeEngine({root, executable: 'claude', node: '/node', env, mcpProfile: 'full', catalog: 'full', schema, isolated: true}), /workDir/);
    const engine = engines.claudeEngine({root, executable: 'claude', node: '/node', env, mcpProfile: 'full', catalog: 'full', schema, isolated: true, workDir});
    engine.prepare([roles.get('reverse'), roles.get('review')]);
    const task = mission(['reverse']).tasks[0];
    const args = engine.command(task, 'p', roles.get('reverse')).args;
    const at = flag => args[args.indexOf(flag) + 1];
    assert.ok(args.includes('--restricted'));
    assert.equal(at('--tools'), roles.get('reverse').tools.join(','));
    assert.equal(at('--agent'), 'aire-reverse');
    assert.ok(args.includes('--strict-mcp-config') && args.includes('--settings'));
    const definition = JSON.parse(fs.readFileSync(at('--agents'), 'utf8'))['aire-reverse'];
    assert.deepEqual(definition.tools, ['Read', 'Grep', 'Glob', 'Bash', 'mcp__rea__*', 'mcp__aire_knowledge__*']);
    assert.deepEqual(definition.disallowedTools, ['Edit', 'Write', 'NotebookEdit']);
    assert.equal(definition.maxTurns, 40);
    assert.match(definition.prompt, /## Skill aire-reverse-engineering\n[\s\S]*Identifique formato/);
    assert.match(definition.prompt, /## Critério de parada/);
    assert.doesNotMatch(definition.prompt, /^---/);
    assert.ok(args.indexOf('--allowedTools') > args.indexOf('--agents'), 'regras headless depois das opções do modo isolado');
    const repo = engines.claudeEngine({root, executable: 'claude', node: '/node', env, mcpProfile: 'full', catalog: 'full', schema});
    assert.ok(!repo.command(task, 'p', roles.get('reverse')).args.includes('--restricted'));
  } finally { fs.rmSync(workDir, {recursive: true, force: true}); }
});

test('motor Codex: exec somente leitura, schema estrito, instruções do TOML e mesmos MCP dos launchers', () => {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aire-codex-'));
  try {
    const env = {CODEX_HOME: path.join(workDir, 'home'), JAVA_HOME: '/jdk'};
    const engine = engines.codexEngine({root, executable: 'codex', node: '/node', env, catalog: 'full', schema, workDir});
    engine.prepare();
    const task = mission(['review']).tasks[0];
    const command = engine.command(task, 'PERGUNTA', roles.get('review'));
    assert.deepEqual(command.args.slice(0, 4), ['exec', '--sandbox', 'read-only', '--skip-git-repo-check']);
    assert.equal(command.args.at(-1), '-');
    assert.ok(command.args.join(' ').includes('mcp_servers.rea.env.JAVA_HOME="/jdk"'));
    assert.match(command.input, /Papel AIRE review: .+\n[\s\S]*PERGUNTA$/);
    const strict = JSON.parse(fs.readFileSync(command.args[command.args.indexOf('--output-schema') + 1], 'utf8'));
    assert.deepEqual(strict.required.sort(), Object.keys(schema.properties).sort());
    fs.writeFileSync(command.outputFile, JSON.stringify(make('review')));
    assert.equal(engine.parse({code: 0, stdout: ''}, command).report.role, 'review');
    assert.match(engine.parse({code: 1, stdout: '', stderr: 'boom'}, {outputFile: path.join(workDir, 'none')}).error, /boom/);
  } finally { fs.rmSync(workDir, {recursive: true, force: true}); }
});

test('overrides MCP do Codex são os mesmos para launcher e orquestrador', () => {
  const {mcpOverrides} = require('../scripts/lib/codex');
  const args = mcpOverrides({root: '/r', node: '/n', catalog: 'full', standardTools: ['a']});
  assert.equal(args.filter(a => a === '-c').length, 9);
  assert.ok(args.includes('mcp_servers.rea.enabled_tools=["a"]'));
  assert.ok(args.includes(`mcp_servers.aire_knowledge.args=${JSON.stringify([path.join('/r', 'scripts', 'knowledge-mcp.js')])}`));
});

function tempRoot() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aire-orch-'));
  for (const file of ['agents/roles.json', 'agents/output.schema.json', 'agents/review.toml', 'config/intelligence.json', '.agents/skills/aire-reverse-engineering/SKILL.md', 'tests/fixtures/native/fixture_native.exe']) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), {recursive: true});
    fs.copyFileSync(path.join(root, file), path.join(dir, file));
  }
  return dir;
}

test('CLI: dry-run não executa nem grava; --run grava o registro da missão em logs/missions', async () => {
  assert.throws(() => parseArgs(['--autonomy', 'full', 'x']), /safe e work/);
  assert.throws(() => parseArgs(['--engine', 'gpt', 'x']), /claude ou codex/);
  assert.throws(() => parseArgs(['--bogus', 'x']), /desconhecida/);
  assert.deepEqual(parseArgs(['--roles', 'a, b', '--', '--literal']).roles, ['a', 'b']);
  const dir = tempRoot();
  const env = {AIRE_CLAUDE_CONFIG_DIR: path.join(dir, 'state'), PATH: ''};
  try {
    let out;
    const artifact = path.join(dir, 'tests/fixtures/native/fixture_native.exe');
    assert.equal(await orchestrate(['--artifact', artifact, 'Qual a função do binário?'], {root: dir, env, output: v => { out = v; }}), 0);
    assert.equal(out.mode, 'dry-run');
    assert.equal(out.artifact.sha256, sha('tests/fixtures/native/fixture_native.exe'));
    assert.deepEqual(out.tasks.map(t => t.role), ['knowledge', 'reverse']);
    assert.ok(!fs.existsSync(path.join(dir, 'logs')), 'dry-run não grava nada');
    await assert.rejects(orchestrate(['--run', 'binário'], {root: dir, env, output: () => {}}), /não encontrado/);

    const code = await orchestrate(['--run', '--roles', 'reverse', '--artifact', artifact, 'Qual o RVA?'], {root: dir, env, output: v => { out = v; },
      execute: async () => ({report: golden('reverse').report, turns: 3})});
    assert.equal(code, 0);
    assert.equal(out.status, 'complete');
    const saved = JSON.parse(fs.readFileSync(path.join(dir, 'logs', 'missions', out.mission, 'summary.json'), 'utf8'));
    assert.equal(saved.facts[0].role, 'reverse');
    assert.ok(fs.existsSync(path.join(env.AIRE_CLAUDE_CONFIG_DIR, 'aire', 'mcp-full.json')));
    const {mission: show} = require('../scripts/lib/orchestrate-cli');
    let listed; show(['list'], {root: dir, output: v => { listed = v; }});
    assert.equal(listed[0].status, 'complete');
    assert.throws(() => show(['show', '../x'], {root: dir, output: () => {}}), /inválido/);
    assert.equal(verdict('reverse', golden('reverse').fixture, out).outcome, 'pass');
    assert.equal(verdict('reverse', {accept: {status: ['done'], mustMention: ['inexistente']}}, out).outcome, 'fail');

    // Workspace isolado: o papel trabalha fora do AIRE, sem os gabaritos, e o diretório some no fim.
    let seen;
    fs.mkdirSync(path.join(dir, 'tests/fixtures/roles'), {recursive: true});
    fs.writeFileSync(path.join(dir, 'tests/fixtures/roles/reverse.json'), '{"gabarito":true}');
    fs.mkdirSync(path.join(dir, '.claude/agents'), {recursive: true});
    fs.writeFileSync(path.join(dir, '.claude/agents/aire-reverse.md'), 'papel');
    fs.writeFileSync(path.join(dir, 'AGENTS.md'), 'regras');
    await orchestrate(['--run', '--workspace', 'isolated', '--roles', 'reverse', '--artifact', artifact, 'Qual o RVA?'], {root: dir, env, output: v => { out = v; },
      execute: async (task, prompt, role, cwd) => {
        seen = {cwd, outside: path.relative(dir, cwd).startsWith('..'), agent: fs.existsSync(path.join(cwd, '.claude/agents/aire-reverse.md')),
          artifact: crypto.createHash('sha256').update(fs.readFileSync(path.join(cwd, 'tests/fixtures/native/fixture_native.exe'))).digest('hex') === sha('tests/fixtures/native/fixture_native.exe'),
          golden: fs.existsSync(path.join(cwd, 'tests/fixtures/roles/reverse.json')), agents: fs.existsSync(path.join(cwd, 'AGENTS.md'))};
        return {report: golden('reverse').report, turns: 1};
      }});
    assert.ok(seen, `executor não chamado: ${JSON.stringify(out.tasks)}`);
    assert.deepEqual({...seen, cwd: undefined}, {cwd: undefined, outside: true, agent: true, artifact: true, golden: false, agents: true});
    assert.equal(out.workspace, 'isolated');
    assert.ok(!fs.existsSync(seen.cwd), 'workspace removido');
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

test('aceite: pass, blocked só com a lacuna prevista, fail nos demais casos', async () => {
  const fixture = {accept: {status: ['done', 'blocked'], prerequisite: 'rga', mustMention: ['64']}};
  const summary = (status, extra = {}) => ({mission: 'm', turnsUsed: 1, costUsd: 0, tasks: [{role: 'shaders', status, attempts: 1}],
    facts: [], gaps: [], ...extra});
  assert.equal(verdict('shaders', fixture, summary('done', {facts: [{role: 'shaders', claim: 'local_size_x = 64'}]})).outcome, 'pass');
  assert.equal(verdict('shaders', fixture, summary('done', {facts: [{role: 'shaders', claim: 'sem número'}]})).outcome, 'fail');
  const blocked = verdict('shaders', fixture, summary('blocked', {gaps: ['shaders: RGA ausente no PATH']}));
  assert.deepEqual([blocked.outcome, blocked.passed], ['blocked', false]);
  assert.equal(verdict('shaders', fixture, summary('blocked', {gaps: ['shaders: cansei']})).outcome, 'fail');
  assert.equal(verdict('shaders', fixture, summary('insufficient-evidence', {gaps: ['shaders: rga']})).outcome, 'fail');
  let listed;
  assert.equal(await accept(['all'], {root, env: {PATH: ''}, output: v => { listed = v; }}), 0);
  assert.equal(listed.length, 8);
  assert.ok(listed.every(item => item.workspace === 'isolated'));
  await assert.rejects(accept(['../x'], {root, env: {}, output: () => {}}), /inválido/);
});

test('measure.js mede só fixtures JavaScript próprias', () => {
  const {measure} = require('../scripts/measure');
  const result = measure(root, 2, 'tests/fixtures/javascript/app.js');
  assert.equal(result.ms.length, 2);
  assert.equal(result.sha256, sha('tests/fixtures/javascript/app.js'));
  assert.ok(result.medianMs > 0);
  assert.throws(() => measure(root, 2, 'scripts/aire.js'), /tests\/fixtures/);
  assert.throws(() => measure(root, 2, 'tests/fixtures/native/fixture_native.c'), /\.js/);
  assert.throws(() => measure(root, 50, 'tests/fixtures/javascript/app.js'), /entre 1 e 20/);
});

test('spawnTask entrega o prompt por stdin e captura a saída', async () => {
  const result = await engines.spawnTask({file: process.execPath, args: ['-e', 'process.stdin.pipe(process.stdout)'], env: process.env, input: 'olá AIRE'});
  assert.deepEqual([result.code, result.stdout], [0, 'olá AIRE']);
});
