'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {randomUUID} = require('node:crypto');
const {spawnSync} = require('node:child_process');
const {scan} = require('./intelligence');
const {retrieve} = require('./knowledge');

function fixture(root, request, {tools, env}) {
  const recipes = [
    {match: /shader|gfx1101|pipeline/i, target: 'shaders/basic.comp', tool: 'rga'},
    {match: /javascript|\bjs\b/i, target: 'javascript/app.js', tool: 'rea'},
    {match: /ghidra|\bpe\b|x64|bin[aá]rio/i, target: 'native/fixture_native.exe', tool: 'ghidra'},
  ];
  const recipe = recipes.find(item => item.match.test(request));
  if (!recipe) throw Error('indique uma fixture JavaScript, PE x64 ou shader');
  const target = path.join(root, 'tests', 'fixtures', recipe.target);
  const knowledge = retrieve(root, request);
  const id = randomUUID();
  const directory = path.join(root, 'logs', 'fixtures', id);
  fs.mkdirSync(directory, {recursive: true});
  const isa = path.join(directory, 'isa.txt');
  const analysis = path.join(directory, 'analysis.csv');
  const command = recipe.tool === 'rga' ? tools.rga : process.execPath;
  if (!command || (recipe.tool === 'ghidra' && !(tools.java && tools.ghidra))) {
    throw Error(`pré-requisito indisponível: ${recipe.tool}`);
  }
  const args = {
    rga: ['-s', 'vk-offline', '-c', 'gfx1101', '--comp', target, '--isa', isa, '--analysis', analysis],
    rea: ['scripts/test-rea-mcp.js', 'full'],
    ghidra: ['scripts/test-rea-ghidra.js'],
  }[recipe.tool];
  const before = scan(target).sha256;
  const started = Date.now();
  const result = spawnSync(command, args, {
    cwd: root, env: {...env, REA_MCP_TOOL_CATALOG_PROFILE: 'full'},
    encoding: 'utf8', timeout: 135000, windowsHide: true,
  });
  const after = scan(target).sha256;
  const produced = recipe.tool !== 'rga' || fs.readdirSync(directory).some(name => name.endsWith('.csv'));
  const report = {
    id, timestamp: new Date().toISOString(), fixture: recipe.target, tool: recipe.tool,
    before, after, durationMs: Date.now() - started,
    exitCode: result.status, errorCode: result.error?.code ?? null,
    stdout: result.stdout, stderr: result.stderr,
    artifacts: fs.readdirSync(directory),
    references: knowledge.matches.map(({source, line, sha256}) => ({source, line, sha256})),
    passed: before === after && result.status === 0 && produced,
  };
  fs.writeFileSync(path.join(directory, 'result.json'), JSON.stringify(report, null, 2) + '\n', {flag: 'wx'});
  return report;
}

function verify(root, target, request, project) {
  const before = scan(target);
  const knowledge = retrieve(root, request, project);
  const started = Date.now();
  const suite = spawnSync(process.execPath, ['--test', 'tests/*.test.js'], {
    cwd: root, encoding: 'utf8', timeout: 60000, windowsHide: true,
  });
  const after = scan(target);
  const report = {
    id: randomUUID(), timestamp: new Date().toISOString(), project: project ?? null,
    target: {name: path.basename(target), before: before.sha256, after: after.sha256},
    baselinePreserved: before.sha256 === after.sha256,
    tests: {command: 'node --test tests/*.test.js', exitCode: suite.status,
      durationMs: Date.now() - started, stdout: suite.stdout, stderr: suite.stderr,
      errorCode: suite.error?.code ?? null},
    references: knowledge.matches.map(({source, line, sha256, metadata}) =>
      ({source, line, sha256, category: metadata.category ?? null})),
    conclusion: 'Verificação de integridade do alvo e regressões da suíte do toolkit.',
  };
  report.passed = report.baselinePreserved && suite.status === 0;
  fs.appendFileSync(path.join(root, 'logs', 'verification.jsonl'), JSON.stringify(report) + '\n');
  return report;
}

module.exports = {verify, fixture};
