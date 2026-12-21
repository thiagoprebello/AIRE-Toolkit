'use strict';
// Aceite por papel com fixtures próprias (`aire accept`): roda o orquestrador com o papel em um
// workspace isolado e confere o resultado contra tests/fixtures/roles/<papel>.json (campo accept).
const fs = require('node:fs');
const path = require('node:path');
const {orchestrate} = require('./orchestrate-cli');

const dir = root => path.join(root, 'tests', 'fixtures', 'roles');

function load(role, root) {
  if (!/^[a-z]+$/.test(role)) throw Error(`papel inválido: ${role}`);
  const file = path.join(dir(root), `${role}.json`);
  if (!fs.existsSync(file)) throw Error(`sem fixture de aceite para o papel ${role}`);
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

// Resultado do aceite:
//   pass    — done, afirmações com as palavras exigidas;
//   blocked — blocked/insufficient-evidence previsto em accept.status e com a lacuna esperada
//             (accept.prerequisite): aceitável, mas a pergunta não foi respondida;
//   fail    — qualquer outro caso.
function verdict(role, fixture, summary) {
  const task = summary.tasks.find(item => item.role === role);
  const problems = [];
  let outcome = 'fail';
  if (!task) problems.push('tarefa do papel ausente');
  else if (task.status === 'done') {
    const claims = role === 'supervisor' && summary.synthesis ? summary.synthesis.findings.map(f => f.claim)
      : summary.facts.filter(f => f.role === role).map(f => f.claim);
    const text = claims.join(' ').toLowerCase();
    for (const word of fixture.accept.mustMention) if (!text.includes(word.toLowerCase())) problems.push(`afirmações não mencionam "${word}"`);
    if (!problems.length) outcome = 'pass';
  } else if (!fixture.accept.status.includes(task.status)) {
    problems.push(`status ${task.status} fora de ${fixture.accept.status.join('|')}${task.reason ? ': ' + task.reason : ''}`);
  } else {
    const gaps = summary.gaps.filter(gap => gap.startsWith(`${role}:`)).join(' ');
    const expected = fixture.accept.prerequisite ? new RegExp(fixture.accept.prerequisite, 'i') : null;
    if (expected && !expected.test(gaps)) problems.push(`${task.status} sem a lacuna esperada (/${fixture.accept.prerequisite}/): ${gaps || 'sem lacunas'}`);
    else outcome = 'blocked';
  }
  return {role, mission: summary.mission, outcome, passed: outcome === 'pass', status: task?.status, attempts: task?.attempts,
    turnsUsed: summary.turnsUsed, costUsd: summary.costUsd, permissionDenials: task?.permissionDenials || [], problems};
}

const usage = 'uso: aire accept <papel|all|a,b> [--engine claude|codex] [--autonomy safe|work] [--workspace isolated|repo] [--run]';

// Código de saída: 0 todos pass; 3 sem falhas mas com blocked; 1 alguma falha.
async function accept(argv, {root, env, tools = {}, output = value => console.log(JSON.stringify(value, null, 2))}) {
  const [target, ...flags] = argv;
  if (!target || target.startsWith('--')) throw Error(usage);
  const roles = target === 'all' ? fs.readdirSync(dir(root)).filter(name => name.endsWith('.json')).map(name => name.slice(0, -5)).sort() : target.split(',');
  if (!flags.includes('--workspace')) flags.push('--workspace', 'isolated');
  const results = [];
  for (const role of roles) {
    const fixture = load(role, root);
    const args = [...flags, '--roles', (fixture.roles || [role]).join(',')];
    if (role !== 'knowledge') args.push('--no-knowledge');
    if (fixture.artifact) args.push('--artifact', path.join(root, fixture.artifact));
    if (fixture.diff) args.push('--diff', path.join(root, fixture.diff));
    let result;
    await orchestrate([...args, '--', fixture.question], {root, env, tools, output: value => { result = value; }});
    if (result.mode === 'dry-run') { results.push({role, mode: 'dry-run', workspace: result.workspace, tasks: result.tasks.map(task => task.role)}); continue; }
    results.push(verdict(role, fixture, result));
    console.error(`AIRE aceite ${role}: ${results.at(-1).outcome} (${results.at(-1).status})`);
  }
  output(results);
  if (results.some(item => item.outcome === 'fail')) return 1;
  return results.some(item => item.outcome === 'blocked') ? 3 : 0;
}

module.exports = {verdict, load, accept, usage};
