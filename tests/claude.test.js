'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const claude = require('../scripts/lib/claude');

const root = path.resolve(__dirname, '..');

test('mcp-config replica os servidores REA e Knowledge passados ao Codex', () => {
  const base = path.join(os.tmpdir(), 'AIRE Toolkit relocado');
  const config = claude.mcpConfig({root: base, node: '/node', catalog: 'full', javaHome: '/jdk', ghidraDir: '/ghidra'});
  assert.deepEqual(Object.keys(config.mcpServers).sort(), ['aire_knowledge', 'rea']);
  const {rea, aire_knowledge: knowledge} = config.mcpServers;
  assert.equal(rea.command, '/node');
  assert.deepEqual(rea.args, [path.join(base, 'runtime', 'rea', 'node_modules', 'rea-agents', 'scripts', 'rea.mjs'), 'mcp']);
  assert.deepEqual(rea.env, {REA_MCP_TOOL_CATALOG_PROFILE: 'full', JAVA_HOME: '/jdk', GHIDRA_INSTALL_DIR: '/ghidra'});
  assert.deepEqual(knowledge.args, [path.join(base, 'scripts', 'knowledge-mcp.js')]);
  assert.ok(JSON.stringify(config).includes('AIRE Toolkit relocado'), 'caminhos derivam da raiz informada');
});

test('plano de execução usa estado dedicado, timeouts MCP e perfil de permissões', () => {
  const env = {LOCALAPPDATA: '/lad', JAVA_HOME: '/jdk', PATH: '/bin'};
  for (const [autonomy, mode, file] of [['safe', 'plan', 'safe.json'], ['work', 'acceptEdits', 'work.json'],
    ['full', 'bypassPermissions', 'full.json']]) {
    const plan = claude.launchPlan({root, node: '/node', autonomy, mcpProfile: 'full', catalog: 'full', env, args: ['-p', '--', 'oi']});
    assert.equal(plan.configDir, path.join('/lad', 'AIRE-Toolkit', 'claude'));
    assert.equal(plan.env.CLAUDE_CONFIG_DIR, plan.configDir);
    assert.equal(plan.env.MCP_TOOL_TIMEOUT, '180000');
    assert.equal(plan.env.MCP_TIMEOUT, '60000');
    assert.deepEqual(plan.args, ['--mcp-config', path.join(plan.configDir, 'aire', 'mcp-full.json'), '--strict-mcp-config',
      '--settings', path.join(root, 'config', 'claude', file), '--permission-mode', mode, '-p', '--', 'oi']);
    assert.ok(fs.existsSync(path.join(root, 'config', 'claude', file)));
  }
  const custom = claude.launchPlan({root, node: '/node', autonomy: 'work', mcpProfile: 'standard', catalog: 'full',
    env: {AIRE_CLAUDE_CONFIG_DIR: '/state', MCP_TOOL_TIMEOUT: '5'}, args: []});
  assert.equal(custom.configDir, '/state');
  assert.equal(custom.env.MCP_TOOL_TIMEOUT, '5');
  assert.match(custom.mcpPath, /mcp-standard\.json$/);
});

test('Safe e Work bloqueiam ampliação de permissões; Full repassa', () => {
  for (const args of [['--dangerously-skip-permissions'], ['--permission-mode', 'bypassPermissions'],
    ['--permission-mode=acceptEdits'], ['--settings', 'x.json'], ['--mcp-config', 'y.json'], ['--add-dir', 'C:\\'],
    ['--allowedTools', 'Bash'], ['--plugin-dir', 'p']]) {
    assert.throws(() => claude.validateClaudeArgs('work', args), /perfil work/);
    assert.throws(() => claude.validateClaudeArgs('safe', args), /perfil safe/);
    assert.doesNotThrow(() => claude.validateClaudeArgs('full', args));
  }
  assert.doesNotThrow(() => claude.validateClaudeArgs('work', ['-p', '--output-format', 'stream-json', '--', '--add-dir']));
  assert.doesNotThrow(() => claude.validateClaudeArgs('safe', ['--resume']));
  assert.throws(() => claude.validateClaudeArgs('yolo', []), /inválido/);
});

test('perfis de settings: Safe e Work negam bypass; Safe nega edição e rede', () => {
  const read = name => JSON.parse(fs.readFileSync(path.join(root, 'config', 'claude', name), 'utf8'));
  const safe = read('safe.json').permissions;
  const work = read('work.json').permissions;
  const full = read('full.json').permissions;
  assert.equal(safe.defaultMode, 'plan');
  assert.equal(work.defaultMode, 'acceptEdits');
  assert.equal(full.defaultMode, 'bypassPermissions');
  for (const p of [safe, work]) {
    assert.equal(p.disableBypassPermissionsMode, 'disable');
    assert.ok(p.deny.includes('Bash(git push *)'));
    assert.ok(p.deny.includes('Read(**/.env)'));
  }
  for (const tool of ['Edit', 'Write', 'NotebookEdit', 'WebFetch', 'WebSearch']) assert.ok(safe.deny.includes(tool), tool);
  assert.equal(work.blockWritesOutsideWorkingDirectories, true);
  // Aprovação automática só para leitura de conhecimento (Safe) e o catálogo Standard do REA (Work).
  const {standardTools} = JSON.parse(fs.readFileSync(path.join(root, 'config', 'context.json'), 'utf8'));
  assert.deepEqual(safe.allow, ['mcp__aire_knowledge__*']);
  // Mais as duas ferramentas REA que só leem evidência já retida (get_evidence_bundle tem readOnlyHint no REA 7.0.0).
  assert.deepEqual(work.allow, ['mcp__aire_knowledge__*', ...standardTools.map(tool => `mcp__rea__${tool}`),
    'mcp__rea__get_evidence_bundle', 'mcp__rea__inspect_analysis_view']);
});

test('findClaude procura AIRE_CLAUDE, runtime e todas as variantes de PATH', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aire-claude-'));
  const bin = path.join(dir, 'bin');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'claude.exe'), '');
  assert.equal(claude.findClaude(dir, {PATH: '/nada', Path: bin}, 'win32'), path.join(bin, 'claude.exe'));
  assert.equal(claude.findClaude(dir, {PATH: '/nada'}, 'win32'), null);
  assert.equal(claude.findClaude(dir, {AIRE_CLAUDE: path.join(bin, 'claude.exe')}, 'win32'), path.join(bin, 'claude.exe'));
  fs.rmSync(dir, {recursive: true});
});

test('telemetria stream-json resume turnos, tokens e chamadas de ferramenta', () => {
  const lines = [
    {type: 'system', subtype: 'init'},
    {type: 'assistant', message: {content: [{type: 'tool_use', name: 'mcp__aire_knowledge__search_knowledge'}]}},
    {type: 'user', message: {content: [{type: 'tool_result', is_error: true}]}},
    {type: 'assistant', message: {content: [{type: 'tool_use', name: 'Read'}, {type: 'text', text: 'ok'}]}},
    {type: 'result', subtype: 'success', is_error: false, duration_ms: 1200, num_turns: 3, total_cost_usd: 0.01,
      usage: {input_tokens: 10, output_tokens: 20, cache_read_input_tokens: 30, cache_creation_input_tokens: 40}},
  ].map(value => JSON.stringify(value)).join('\r\n') + '\nnão-json\n';
  const summary = claude.summarizeStreamJson(lines);
  assert.equal(summary.events, 5);
  assert.equal(summary.invalidLines, 1);
  assert.equal(summary.totalToolCalls, 2);
  assert.equal(summary.toolErrors, 1);
  assert.deepEqual(summary.result, {subtype: 'success', isError: false, durationMs: 1200, durationApiMs: undefined,
    turns: 3, costUsd: 0.01, inputTokens: 10, outputTokens: 20, cacheReadTokens: 30, cacheCreationTokens: 40});
});
