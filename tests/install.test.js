'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const {createHash} = require('node:crypto');
const lib = require('../scripts/lib/install');

const root = path.resolve(__dirname, '..');
const temp = t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aire-install-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  return dir;
};
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
async function serve(t, handler) {
  const server = http.createServer(handler);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return `http://127.0.0.1:${server.address().port}/file`;
}

test('opções do instalador', () => {
  assert.equal(lib.parseInstallArgs([]).engine, null);
  assert.equal(lib.parseInstallArgs(['--engine', 'codex']).engine, 'codex');
  const parsed = lib.parseInstallArgs(['--engine=both', '--no-ghidra', '--semantic', '--yes', '--dry-run']);
  assert.deepEqual(parsed, {engine: 'both', ghidra: false, semantic: true, yes: true, dryRun: true, help: false});
  assert.throws(() => lib.parseInstallArgs(['--engine', 'gemini']), /--engine/);
  assert.throws(() => lib.parseInstallArgs(['--engine']), /--engine/);
  assert.throws(() => lib.parseInstallArgs(['--force']), /--force/);
});

test('Claude Code dispensa o Codex e vice-versa', () => {
  const tools = {node: 'n', java: 'j', ghidra: 'g'};
  assert.deepEqual(lib.missingPrerequisites({tools, rea: true, claude: 'c'}), []);
  assert.deepEqual(lib.missingPrerequisites({tools: {...tools, codex: 'x'}, rea: true, claude: null}), []);
  assert.deepEqual(lib.missingPrerequisites({tools, rea: true, claude: null}), ['claude or codex']);
  assert.deepEqual(lib.missingPrerequisites({tools: {node: 'n'}, rea: false, claude: 'c'}), ['rea', 'java', 'ghidra']);
  assert.deepEqual(lib.missingPrerequisites({tools: {node: 'n'}, rea: true, claude: 'c', ghidra: false}), []);
});

test('seleção mantém o que já existe e não troca o motor instalado', () => {
  const ids = (argv, installed) => lib.selectComponents(lib.parseInstallArgs(argv), installed).filter(c => !c.present).map(c => c.id);
  assert.deepEqual(ids([], {}), ['rea', 'java', 'ghidra', 'claude']);
  assert.deepEqual(ids([], {codex: 'x', rea: 'r'}), ['java', 'ghidra']);
  assert.deepEqual(ids(['--engine', 'claude'], {codex: 'x'}), ['rea', 'java', 'ghidra', 'claude']);
  assert.deepEqual(ids(['--engine', 'none', '--no-ghidra'], {}), ['rea']);
});

test('todo componente instalável tem fonte HTTPS, SHA-256 ou lockfile, e tamanhos', () => {
  const versions = JSON.parse(fs.readFileSync(path.join(root, 'config', 'observed-versions.json'), 'utf8'));
  for (const id of ['node', ...Object.keys(lib.layout)]) {
    assert.match(versions[id].url, /^https:\/\//, id);
    assert.match(versions[id].sha256, /^[0-9a-f]{64}$/, id);
  }
  for (const id of ['node', 'rea', 'semantic', ...Object.keys(lib.layout)]) {
    assert.ok(versions[id].bytes > 0 && versions[id].unpackedBytes > versions[id].bytes, id);
  }
  const lock = JSON.parse(fs.readFileSync(path.join(root, versions.rea.lock), 'utf8'));
  assert.equal(lock.packages['node_modules/rea-agents'].version, versions.rea.version);
  for (const [name, item] of Object.entries(lock.packages)) if (name) assert.ok(item.integrity, name);
});

test('download retoma após queda e confere o hash', async t => {
  const dir = temp(t);
  const bytes = Buffer.alloc(200000, 'aire');
  const ranges = [];
  const url = await serve(t, (request, response) => {
    ranges.push(request.headers.range);
    const start = Number(/bytes=(\d+)-/.exec(request.headers.range || '')?.[1] || 0);
    response.writeHead(start ? 206 : 200, {'content-length': bytes.length - start});
    if (ranges.length === 1) response.write(bytes.subarray(0, 50000), () => setTimeout(() => response.destroy(), 50));
    else response.end(bytes.subarray(start));
  });
  const file = path.join(dir, 'a.zip');
  await lib.download({url, sha256: digest(bytes), file, delay: 1});
  assert.equal(ranges[0], undefined);
  assert.match(ranges[1], /^bytes=\d+-$/);
  assert.deepEqual(fs.readFileSync(file), bytes);
  await lib.download({url: 'http://127.0.0.1:1/', sha256: digest(bytes), file, attempts: 1});
});

test('conteúdo adulterado é recusado e removido', async t => {
  const dir = temp(t);
  const url = await serve(t, (_, response) => response.end('adulterado'));
  const file = path.join(dir, 'a.zip');
  await assert.rejects(lib.download({url, sha256: digest('original'), file, attempts: 2, delay: 1}), /SHA-256 divergente/);
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('instalação de pacote preserva conteúdo anterior e recusa pacote sem o executável', async t => {
  const dir = temp(t);
  const bytes = 'pacote';
  const url = await serve(t, (_, response) => response.end(bytes));
  const versions = {claude: {url, sha256: digest(bytes)}};
  const target = path.join(dir, 'runtime', 'claude');
  fs.mkdirSync(target, {recursive: true});
  fs.writeFileSync(path.join(target, 'nota.txt'), 'do usuário');

  const empty = (_, stage) => fs.mkdirSync(path.join(stage, 'package'), {recursive: true});
  await assert.rejects(lib.installArchive('claude', {root: dir, versions, extractImpl: empty}), /claude\.exe/);
  assert.equal(fs.readFileSync(path.join(target, 'nota.txt'), 'utf8'), 'do usuário');

  const full = (file, stage) => { empty(file, stage); fs.writeFileSync(path.join(stage, 'package', 'claude.exe'), ''); };
  const previous = await lib.installArchive('claude', {root: dir, versions, extractImpl: full});
  assert.ok(fs.existsSync(path.join(target, 'claude.exe')));
  assert.equal(fs.readFileSync(path.join(previous, 'nota.txt'), 'utf8'), 'do usuário');
  assert.ok(!fs.readdirSync(path.join(dir, 'runtime')).some(name => name.startsWith('.stage')));
});
