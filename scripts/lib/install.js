'use strict';
// Provisionamento das dependências fixadas em config/. Usado por scripts/install.js (Install.cmd).
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {spawnSync} = require('node:child_process');
const {setTimeout: sleep} = require('node:timers/promises');
const {findFile} = require('./find');

const engines = ['claude', 'codex', 'both', 'none'];

function parseInstallArgs(argv) {
  const options = {engine: null, ghidra: true, semantic: false, yes: false, dryRun: false, help: false};
  const flags = {
    '--no-ghidra': ['ghidra', false], '--semantic': ['semantic', true], '--yes': ['yes', true],
    '--dry-run': ['dryRun', true], '--help': ['help', true],
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (Object.hasOwn(flags, arg)) { options[flags[arg][0]] = flags[arg][1]; continue; }
    if (arg === '--engine' || arg.startsWith('--engine=')) {
      const value = arg === '--engine' ? argv[++i] : arg.slice('--engine='.length);
      if (!engines.includes(value)) throw Error(`--engine: ${engines.join(' | ')}`);
      options.engine = value;
      continue;
    }
    throw Error(`opção desconhecida / unknown option: ${arg}`);
  }
  return options;
}

// Um motor de agentes (Codex ou Claude Code) basta; nenhum dos dois é obrigatório isoladamente.
function missingPrerequisites({tools, rea, claude, ghidra = true}) {
  const missing = [];
  if (!tools.node) missing.push('node');
  if (!tools.codex && !claude) missing.push('claude or codex');
  if (!rea) missing.push('rea');
  if (ghidra) for (const id of ['java', 'ghidra']) if (!tools[id]) missing.push(id);
  return missing;
}

// Sem --engine, mantém o motor já instalado; numa máquina sem nenhum, instala o Claude Code.
function selectComponents(options, installed) {
  const engine = options.engine ?? (installed.claude || installed.codex ? 'none' : 'claude');
  const wanted = ['rea'];
  if (options.ghidra) wanted.push('java', 'ghidra');
  if (engine === 'claude' || engine === 'both') wanted.push('claude');
  if (engine === 'codex' || engine === 'both') wanted.push('codex');
  if (options.semantic) wanted.push('semantic');
  return wanted.map(id => ({id, present: Boolean(installed[id]), location: installed[id] || null}));
}

// O disco precisa comportar tudo que será extraído e o maior pacote ainda compactado.
function requiredBytes(ids, versions) {
  const items = ids.map(id => versions[id]);
  return items.reduce((sum, item) => sum + item.unpackedBytes, 0) + Math.max(0, ...items.map(item => item.bytes));
}

async function sha256(file) {
  const hash = createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

// Baixa para <file>.partial, retoma downloads interrompidos e só entrega o arquivo se o SHA-256 conferir.
async function download({url, sha256: expected, file, fetchImpl = fetch, attempts = 4, delay = 2000, onProgress = () => {}}) {
  fs.mkdirSync(path.dirname(file), {recursive: true});
  if (fs.existsSync(file)) {
    if (await sha256(file) === expected) return file;
    fs.rmSync(file);
  }
  const partial = file + '.partial';
  for (let attempt = 1; ; attempt++) {
    try {
      let offset = fs.existsSync(partial) ? fs.statSync(partial).size : 0;
      const response = await fetchImpl(url, {headers: offset ? {Range: `bytes=${offset}-`} : {}});
      if (response.status === 416) {
        // O parcial já tem o tamanho total (ou é inválido); o hash abaixo decide.
        await response.body?.cancel();
      } else {
        if (!response.ok) throw Error(`HTTP ${response.status}`);
        if (offset && response.status !== 206) offset = 0;
        const length = Number(response.headers.get('content-length')) || 0;
        const total = length ? offset + length : 0;
        const handle = fs.openSync(partial, offset ? 'a' : 'w');
        try {
          for await (const chunk of response.body) {
            fs.writeSync(handle, chunk);
            offset += chunk.length;
            onProgress(offset, total);
          }
        } finally { fs.closeSync(handle); }
        if (total && offset !== total) throw Error('download incompleto');
      }
      const actual = await sha256(partial);
      if (actual !== expected) {
        fs.rmSync(partial);
        throw Error(`SHA-256 divergente: esperado ${expected}, obtido ${actual}`);
      }
      fs.renameSync(partial, file);
      return file;
    } catch (error) {
      if (attempt >= attempts) throw Error(`${path.basename(file)}: ${error.message}${error.cause ? ` (${error.cause.code || error.cause.message})` : ''}`);
      await sleep(delay * attempt);
    }
  }
}

function runChecked(file, args, options = {}) {
  const result = spawnSync(file, args, {stdio: 'inherit', ...options});
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(`${path.basename(file)} terminou com código ${result.status}`);
}

// O tar.exe do Windows (bsdtar) lê ZIP e TGZ. O caminho fixo evita o GNU tar do Git, que não lê ZIP.
function extract(archive, destination) {
  fs.mkdirSync(destination, {recursive: true});
  const tar = process.platform === 'win32' ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
  runChecked(tar, ['-xf', archive, '-C', destination]);
}

// Antivírus pode segurar arquivos recém-extraídos por alguns segundos.
async function rename(from, to, attempts = 10) {
  for (let attempt = 1; ; attempt++) {
    try { fs.renameSync(from, to); return; } catch (error) {
      if (attempt >= attempts || !['EPERM', 'EBUSY', 'EACCES'].includes(error.code)) throw error;
      await sleep(500 * attempt);
    }
  }
}

// Coloca a pasta pronta no destino. O que já existia ali é renomeado, nunca apagado.
async function place(source, target, stamp = Date.now()) {
  fs.mkdirSync(path.dirname(target), {recursive: true});
  let previous = null;
  if (fs.existsSync(target)) {
    if (fs.readdirSync(target).length) {
      previous = `${target}.anterior-${stamp}`;
      await rename(target, previous);
    } else fs.rmdirSync(target);
  }
  await rename(source, target);
  return previous;
}

const layout = {
  java: {target: 'runtime/java', archive: 'java.zip', names: ['java.exe']},
  ghidra: {target: 'tools/ghidra', archive: 'ghidra.zip', names: ['ghidraRun.bat']},
  codex: {target: 'runtime/codex', archive: 'codex.zip', names: ['codex.exe', 'codex-x86_64-pc-windows-msvc.exe']},
  claude: {target: 'runtime/claude', archive: 'claude.tgz', names: ['claude.exe'], inner: 'package'},
};

async function installArchive(id, {root, versions, extractImpl = extract, ...io}) {
  const {target, archive, names, inner = ''} = layout[id];
  const {url, sha256: expected} = versions[id];
  const file = await download({url, sha256: expected, file: path.join(root, 'runtime', '.downloads', archive), ...io});
  const stage = path.join(root, 'runtime', `.stage-${id}`);
  fs.rmSync(stage, {recursive: true, force: true});
  try {
    await extractImpl(file, stage);
    const source = path.join(stage, inner);
    if (!findFile(source, names)) throw Error(`${id}: ${names[0]} não encontrado no pacote`);
    const previous = await place(source, path.join(root, target));
    fs.rmSync(file);
    return previous;
  } finally { fs.rmSync(stage, {recursive: true, force: true, maxRetries: 5, retryDelay: 500}); }
}

function npmCli(node) {
  const file = path.join(path.dirname(node), 'node_modules', 'npm', 'bin', 'npm-cli.js');
  if (!fs.existsSync(file)) throw Error('npm portátil ausente ao lado do node.exe');
  return file;
}

// npm ci usa o lockfile versionado, com integridade por pacote e sem scripts de instalação de terceiros.
async function installNpm(id, {root, node, env = process.env}) {
  const stage = path.join(root, 'runtime', `.stage-${id}`);
  fs.rmSync(stage, {recursive: true, force: true});
  fs.mkdirSync(stage, {recursive: true});
  try {
    for (const name of ['package.json', 'package-lock.json']) fs.copyFileSync(path.join(root, 'config', id, name), path.join(stage, name));
    runChecked(node, [npmCli(node), 'ci', '--ignore-scripts', '--no-audit', '--no-fund', '--registry=https://registry.npmjs.org/'], {cwd: stage, env});
    return await place(stage, path.join(root, 'runtime', id));
  } finally { fs.rmSync(stage, {recursive: true, force: true, maxRetries: 5, retryDelay: 500}); }
}

async function semanticReady(root, model) {
  const runtime = path.join(root, model.runtime);
  if (!fs.existsSync(path.join(runtime, 'node_modules', '@huggingface', 'transformers', 'package.json'))) return false;
  for (const [name, expected] of Object.entries(model.sha256)) {
    const file = path.join(runtime, 'models', model.directory, name);
    if (!fs.existsSync(file) || await sha256(file) !== expected) return false;
  }
  return true;
}

async function installSemantic({root, node, env, model, ...io}) {
  const staged = path.join(root, 'runtime', '.downloads', 'semantic');
  for (const [name, expected] of Object.entries(model.sha256)) {
    await download({url: `${model.repository}/resolve/${model.revision}/${name}`, sha256: expected, file: path.join(staged, name), ...io});
  }
  const previous = await installNpm('semantic', {root, node, env});
  await place(staged, path.join(root, model.runtime, 'models', model.directory));
  return previous;
}

module.exports = {parseInstallArgs, missingPrerequisites, selectComponents, requiredBytes, sha256, download, extract,
  place, installArchive, installNpm, semanticReady, installSemantic, runChecked, layout};
