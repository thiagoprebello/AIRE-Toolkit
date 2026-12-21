'use strict';
// `aire orchestrate` e `aire mission`: E/S do orquestrador (ver scripts/lib/orchestrator.js).
const fs = require('node:fs');
const path = require('node:path');
const orchestrator = require('./orchestrator');
const engines = require('./engines');
const os = require('node:os');
const {scan} = require('./intelligence');
const {listFiles} = require('./claude-assets');

const usage = 'uso: aire orchestrate [--engine claude|codex] [--autonomy safe|work] [--mcp-profile <perfil>] [--roles a,b] [--artifact <arquivo>] [--diff <arquivo>] [--workspace repo|isolated] [--no-knowledge] [--run] <tarefa>';

function parseArgs(args) {
  const options = {engine: 'claude', autonomy: 'work', knowledge: true, run: false, workspace: 'repo'};
  const valued = {'--engine': 'engine', '--autonomy': 'autonomy', '--mcp-profile': 'mcpProfile', '--roles': 'roles', '--artifact': 'artifact', '--diff': 'diff', '--workspace': 'workspace'};
  const rest = [...args];
  while (rest[0]?.startsWith('--')) {
    const flag = rest.shift();
    if (flag === '--') break;
    if (flag === '--run') options.run = true;
    else if (flag === '--no-knowledge') options.knowledge = false;
    else if (valued[flag]) {
      const value = rest.shift();
      if (!value || value.startsWith('--')) throw Error(`${flag} exige um valor`);
      options[valued[flag]] = value;
    } else throw Error(`opção desconhecida: ${flag}. ${usage}`);
  }
  if (!rest.length) throw Error(usage);
  if (!['claude', 'codex'].includes(options.engine)) throw Error('motor deve ser claude ou codex');
  if (!['safe', 'work'].includes(options.autonomy)) throw Error('o orquestrador aceita só os perfis safe e work');
  if (!['repo', 'isolated'].includes(options.workspace)) throw Error('workspace deve ser repo ou isolated');
  options.request = rest.join(' ');
  options.roles = options.roles ? options.roles.split(',').map(item => item.trim()).filter(Boolean) : null;
  return options;
}

function identity(root, file) {
  const info = scan(file);
  const relative = path.relative(root, info.path);
  return {...info, name: path.basename(info.path), relative: relative.startsWith('..') || path.isAbsolute(relative) ? null : relative.split(path.sep).join('/')};
}

// Workspace isolado: diretório temporário fora do AIRE com só as instruções, os papéis, as skills,
// os auxiliares de medição e o artefato/diff da missão. Com o Claude Code, leituras fora do diretório
// de trabalho pedem permissão e são negadas em -p, então o papel não vê gabaritos nem o resto do repo.
const workspaceFiles = ['AGENTS.md', 'CLAUDE.md', 'scripts/measure.js'];
function createWorkspace(root, mission) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `aire-mission-${mission.id}-`));
  const copy = (from, to) => { fs.mkdirSync(path.dirname(path.join(dir, to)), {recursive: true}); fs.copyFileSync(from, path.join(dir, to)); };
  for (const name of workspaceFiles) if (fs.existsSync(path.join(root, name))) copy(path.join(root, name), name);
  for (const sub of ['agents', 'skills']) {
    for (const name of listFiles(path.join(root, '.claude', sub))) copy(path.join(root, '.claude', sub, name), `.claude/${sub}/${name}`);
  }
  for (const key of ['artifact', 'diff']) {
    const item = mission[key];
    if (!item) continue;
    item.relative = item.relative || `artifacts/${item.name}`;
    copy(item.path, item.relative);
  }
  return dir;
}

function missionsDir(root) { return path.join(root, 'logs', 'missions'); }

function makeEngine(options, {root, tools, env, contract, workDir}) {
  const {mcpProfiles: {default: defaultProfile, ...catalogs}} = JSON.parse(fs.readFileSync(path.join(root, 'config', 'intelligence.json'), 'utf8'));
  const mcpProfile = options.mcpProfile || defaultProfile;
  if (!catalogs[mcpProfile]) throw Error(`perfil MCP desconhecido: ${mcpProfile}`);
  const common = {root, node: process.execPath, env, catalog: catalogs[mcpProfile], schema: contract.schema};
  if (options.engine === 'claude') {
    const executable = require('./claude').findClaude(root, env) || 'claude';
    return {engine: engines.claudeEngine({...common, executable, autonomy: options.autonomy, mcpProfile,
      isolated: options.workspace === 'isolated', workDir, schemaPath: contract.schemaPath}), executable, found: executable !== 'claude'};
  }
  const executable = tools.codex || 'codex';
  return {engine: engines.codexEngine({...common, executable, workDir}), executable, found: Boolean(tools.codex)};
}

function redact(args) {
  return args.map((arg, i) => args[i - 1] === '--json-schema' ? '<agents/output.schema.json>' : arg);
}

async function orchestrate(args, {root, tools = {}, env = process.env, output, execute}) {
  const options = parseArgs(args);
  const contract = orchestrator.loadContract(root);
  const artifact = options.artifact ? identity(root, options.artifact) : null;
  const diff = options.diff ? identity(root, options.diff) : null;
  const roleIds = orchestrator.route(options.request, contract.roles, {explicit: options.roles, diff: Boolean(diff), knowledge: options.knowledge, maxThreads: contract.limits.maxThreads});
  const mission = orchestrator.createMission({request: options.request, roleIds, roles: contract.roles, artifact, diff, engine: options.engine, limits: contract.limits});
  mission.workspaceMode = options.workspace;
  const workDir = path.join(missionsDir(root), mission.id);
  const {engine, executable, found} = makeEngine(options, {root, tools, env, contract, workDir});
  mission.autonomy = engine.autonomy;

  if (!options.run) {
    output({
      mission: mission.id, mode: 'dry-run', engine: options.engine, autonomy: engine.autonomy, workspace: options.workspace, executable, engineFound: found,
      artifact, diff, limits: mission.limits,
      tasks: mission.tasks.map(task => {
        const command = engine.command(task, '', contract.roles.get(task.role));
        return {id: task.id, role: task.role, phase: task.phase, maxTurns: task.maxTurns, evidence: contract.roles.get(task.role).evidence,
          headlessAllow: contract.roles.get(task.role).headless?.allow || [],
          command: [path.basename(command.file), ...redact(command.args)]};
      }),
      execution: 'Nenhum agente executado. Revise papéis, artefato e autorização e repita com --run.',
    });
    return 0;
  }
  if (!found && !execute) throw Error(`${options.engine} não encontrado; rode Doctor.cmd`);
  engine.prepare([...new Set(mission.tasks.map(task => task.role))].map(id => contract.roles.get(id)));
  fs.mkdirSync(workDir, {recursive: true});
  const cwd = options.workspace === 'isolated' ? createWorkspace(root, mission) : root;
  if (cwd !== root) mission.workspace = cwd;
  const save = state => fs.writeFileSync(path.join(workDir, 'mission.json'), JSON.stringify(state, null, 2));
  const timeoutMs = (contract.limits.taskTimeoutMinutes || 20) * 60000;
  const run = execute || (async (task, prompt, role) => {
    const command = engine.command(task, prompt, role);
    const base = path.join(workDir, `${task.id}.attempt${task.attempts + 1}`);
    fs.writeFileSync(`${base}.prompt.txt`, prompt);
    const result = await engines.spawnTask({...command, cwd, timeoutMs});
    fs.writeFileSync(`${base}.stdout.txt`, result.stdout);
    if (result.stderr) fs.writeFileSync(`${base}.stderr.txt`, result.stderr);
    return engine.parse(result, command);
  });
  console.error(`AIRE: missão ${mission.id} com ${mission.tasks.length} tarefa(s) (${mission.tasks.map(task => task.role).join(', ')}); registro em ${path.relative(root, workDir)}`);
  let summary;
  try {
    summary = await orchestrator.runMission(mission, {roles: contract.roles, schema: contract.schema, schemaPath: contract.schemaPath, execute: (task, prompt, role) => run(task, prompt, role, cwd), save});
  } finally {
    if (cwd !== root) fs.rmSync(cwd, {recursive: true, force: true});
  }
  summary.workspace = options.workspace;
  fs.writeFileSync(path.join(workDir, 'summary.json'), JSON.stringify(summary, null, 2));
  output(summary);
  return summary.status === 'complete' ? 0 : 1;
}

function mission(args, {root, output}) {
  const [action, id, ...extra] = args;
  const base = missionsDir(root);
  if (action === 'list' && !id) {
    const list = fs.existsSync(base) ? fs.readdirSync(base, {withFileTypes: true}).filter(item => item.isDirectory()).map(item => {
      const file = path.join(base, item.name, 'mission.json');
      if (!fs.existsSync(file)) return {mission: item.name, status: 'unknown'};
      const state = JSON.parse(fs.readFileSync(file, 'utf8'));
      return {mission: state.id, status: state.status, engine: state.engine, roles: state.tasks.map(task => `${task.role}:${task.status}`), request: state.request};
    }) : [];
    output(list);
    return 0;
  }
  if (action === 'show' && id && !extra.length) {
    if (!/^[0-9A-Za-z-]{1,64}$/.test(id)) throw Error('identificador de missão inválido');
    const dir = path.join(base, id);
    const file = ['summary.json', 'mission.json'].map(name => path.join(dir, name)).find(name => fs.existsSync(name));
    if (!file) throw Error('missão não encontrada');
    output(JSON.parse(fs.readFileSync(file, 'utf8')));
    return 0;
  }
  throw Error('uso: aire mission list | show <id>');
}

module.exports = {parseArgs, orchestrate, mission, usage};
