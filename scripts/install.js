'use strict';
// Install.cmd -> install.ps1 (Node portátil) -> este script (demais dependências e verificação).
const fs = require('node:fs');
const path = require('node:path');
const {createInterface} = require('node:readline/promises');
const {spawnSync} = require('node:child_process');
const {findFile} = require('./lib/find');
const {findClaude} = require('./lib/claude');
const lib = require('./lib/install');

const root = path.resolve(__dirname, '..');
const readJson = name => JSON.parse(fs.readFileSync(path.join(root, 'config', name), 'utf8').replace(/^\uFEFF/, ''));
const versions = readJson('observed-versions.json');
const manifest = readJson('tools.json');
const model = readJson('intelligence.json').knowledge.semantic;
const portuguese = Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase().startsWith('pt');
const t = (pt, en) => portuguese ? pt : en;
const mb = bytes => `${Math.round(bytes / 1e6)} MB`;

const labels = {
  rea: t('ponte entre a IA e as ferramentas de análise', 'bridge between the AI and the analysis tools'),
  java: t('exigido pelo Ghidra', 'required by Ghidra'),
  ghidra: t('análise de binários nativos', 'native binary analysis'),
  claude: t('motor de IA; exige conta Anthropic própria', 'AI engine; needs your own Anthropic account'),
  codex: t('motor de IA; exige conta OpenAI própria', 'AI engine; needs your own OpenAI account'),
  semantic: t('busca semântica local', 'local semantic search'),
};

const usage = `Install.cmd [--engine claude|codex|both|none] [--no-ghidra] [--semantic] [--yes] [--dry-run]

  --engine     ${t('motor de IA (padrão: mantém o que já existe; sem nenhum, Claude Code)', 'AI engine (default: keep an existing one, otherwise Claude Code)')}
  --no-ghidra  ${t('não instala Ghidra e Java', 'skip Ghidra and Java')}
  --semantic   ${t('instala também a busca semântica local', 'also install local semantic search')}
  --yes        ${t('não pede confirmação', 'do not ask for confirmation')}
  --dry-run    ${t('só mostra o plano', 'only show the plan')}`;

async function detect() {
  const tools = Object.fromEntries(manifest.map(item => [item.id, findFile(path.join(root, ...item.folder.split('\\')), item.names)]));
  const rea = path.join(root, 'runtime', 'rea', 'node_modules', 'rea-agents', 'scripts', 'rea.mjs');
  return {
    ...tools, claude: findClaude(root, process.env), rea: fs.existsSync(rea) ? rea : null,
    semantic: await lib.semanticReady(root, model) ? path.join(root, model.runtime) : null,
  };
}

function progress(id) {
  let last = -1;
  return (done, total) => {
    const step = total ? Math.floor(done / total * 10) : Math.floor(done / 5e7);
    if (step === last) return;
    last = step;
    console.log(`  ${id}: ${mb(done)}${total ? ` / ${mb(total)} (${Math.floor(done / total * 100)}%)` : ''}`);
  };
}

async function confirm() {
  if (!process.stdin.isTTY) throw Error(t('sem terminal interativo; use --yes para confirmar', 'no interactive terminal; use --yes to confirm'));
  const input = createInterface({input: process.stdin, output: process.stdout});
  try { return /^(s|sim|y|yes)$/i.test((await input.question(t('Continuar? [s/N] ', 'Continue? [y/N] '))).trim()); }
  finally { input.close(); }
}

function verify(installed, ghidra) {
  const env = {...process.env, AIRE_ROOT: root};
  if (ghidra) {
    env.JAVA_HOME = path.dirname(path.dirname(installed.java));
    env.GHIDRA_INSTALL_DIR = path.dirname(installed.ghidra);
  }
  const hasEngine = installed.claude || installed.codex;
  const checks = [
    ['Setup', ['scripts/aire.js', 'setup', ...(!hasEngine ? ['--core'] : ghidra ? [] : ['--no-ghidra'])]],
    ['REA MCP', ['scripts/test-rea-mcp.js']],
    ...(ghidra ? [['REA + Ghidra', ['scripts/test-rea-ghidra.js']]] : []),
  ];
  return checks.map(([name, args]) => {
    console.log(`\n== ${name}`);
    return [name, spawnSync(process.execPath, args, {cwd: root, env, stdio: 'inherit'}).status === 0];
  });
}

async function main() {
  const options = lib.parseInstallArgs(process.argv.slice(2));
  if (options.help) { console.log(usage); return 0; }
  if (!options.dryRun && (process.platform !== 'win32' || process.arch !== 'x64')) throw Error(t('requer Windows x64', 'Windows x64 required'));

  let installed = await detect();
  const plan = lib.selectComponents(options, installed);
  const pending = plan.filter(item => !item.present).map(item => item.id);
  console.log(`\nAIRE Toolkit: ${root}\n`);
  for (const {id, present, location} of plan) {
    console.log(present ? `  [ok] ${id}: ${t('já instalado, mantido', 'already installed, kept')} (${location})`
      : `  [ + ] ${id} ${versions[id].version}: ${labels[id]} (~${mb(versions[id].bytes)})`);
  }
  if (pending.length) {
    const needed = lib.requiredBytes(pending, versions);
    const {bavail, bsize} = fs.statfsSync(root);
    console.log(`\n${t('Download', 'Download')}: ~${mb(pending.reduce((sum, id) => sum + versions[id].bytes, 0))}. ${t('Espaço necessário', 'Disk space needed')}: ~${mb(needed)}.`);
    console.log(t('Tudo vem das fontes oficiais, com hash conferido, e fica dentro desta pasta.', 'Everything comes from the official sources, is hash-checked and stays inside this folder.'));
    console.log(t('Cada componente segue a licença do fornecedor: THIRD_PARTY_LICENSES.md', 'Each component follows its vendor license: THIRD_PARTY_LICENSES.md'));
    if (options.dryRun) return 0;
    if (bavail * bsize < needed) throw Error(t('espaço em disco insuficiente', 'not enough disk space'));
    if (!options.yes && !await confirm()) { console.log(t('Cancelado. Nada foi instalado.', 'Cancelled. Nothing was installed.')); return 2; }
  } else if (options.dryRun) return 0;

  for (const id of pending) {
    console.log(`\n== ${id} ${versions[id].version}`);
    const io = {onProgress: progress(id)};
    const previous = id === 'rea' ? await lib.installNpm('rea', {root, node: process.execPath})
      : id === 'semantic' ? await lib.installSemantic({root, node: process.execPath, model, ...io})
        : await lib.installArchive(id, {root, versions, ...io});
    if (previous) console.log(`  ${t('conteúdo anterior preservado em', 'previous content kept in')} ${previous}`);
  }

  installed = await detect();
  const results = verify(installed, options.ghidra);
  console.log(`\n== ${t('Resultado', 'Result')}`);
  for (const [name, ok] of results) console.log(`  ${ok ? '[ok]' : t('[FALHOU]', '[FAILED]')} ${name}`);
  if (results.some(([, ok]) => !ok)) {
    console.error(t('A instalação terminou, mas uma verificação falhou. Rode .\\Install.cmd de novo ou veja INSTALLATION.md.',
      'Installation finished, but a check failed. Run .\\Install.cmd again or see INSTALLATION.md.'));
    return 1;
  }
  console.log(`\n${t('Pronto. Próximo passo', 'Done. Next step')}:`);
  if (installed.claude) console.log(`  .\\Start-Claude-Safe.cmd   ${t('e faça login com /login na primeira vez', 'then sign in with /login the first time')}`);
  if (installed.codex) console.log(`  .\\Start-Safe.cmd          ${t('e faça login na primeira vez', 'then sign in the first time')}`);
  if (!installed.claude && !installed.codex) console.log('  .\\Install.cmd --engine claude');
  return 0;
}

main().then(code => { process.exitCode = code; }).catch(error => { console.error(`AIRE: ${error.message}`); process.exitCode = 1; });
