'use strict';
// Aceite por papel com fixtures próprias: roda o orquestrador com o papel isolado e confere o
// resultado contra tests/fixtures/roles/<papel>.json (campo accept).
// Uso: node scripts/accept-role.js <papel|all> [--engine claude|codex] [--autonomy safe|work] [--run]
const fs = require('node:fs');
const path = require('node:path');
const {orchestrate} = require('./lib/orchestrate-cli');

const root = path.resolve(__dirname, '..');
const dir = path.join(root, 'tests', 'fixtures', 'roles');

function load(role) {
  const file = path.join(dir, `${role}.json`);
  if (!fs.existsSync(file)) throw Error(`sem fixture de aceite para o papel ${role}`);
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function verdict(role, fixture, summary) {
  const task = summary.tasks.find(item => item.role === role);
  const problems = [];
  if (!task) problems.push('tarefa do papel ausente');
  else if (!fixture.accept.status.includes(task.status)) problems.push(`status ${task.status} fora de ${fixture.accept.status.join('|')}${task.reason ? ': ' + task.reason : ''}`);
  if (task?.status === 'done') {
    const claims = role === 'supervisor' && summary.synthesis ? summary.synthesis.findings.map(f => f.claim)
      : summary.facts.filter(f => f.role === role).map(f => f.claim);
    const text = claims.join(' ').toLowerCase();
    for (const word of fixture.accept.mustMention) if (!text.includes(word.toLowerCase())) problems.push(`afirmações não mencionam "${word}"`);
  }
  return {role, mission: summary.mission, status: task?.status, attempts: task?.attempts, turnsUsed: summary.turnsUsed, costUsd: summary.costUsd, passed: !problems.length, problems};
}

async function main(argv) {
  const [target, ...flags] = argv;
  if (!target) throw Error('uso: node scripts/accept-role.js <papel|all> [--engine claude|codex] [--autonomy safe|work] [--run]');
  const roles = target === 'all' ? fs.readdirSync(dir).filter(name => name.endsWith('.json')).map(name => name.slice(0, -5)).sort() : [target];
  const env = {...process.env, AIRE_ROOT: root, CODEX_HOME: process.env.CODEX_HOME || path.join(process.env.LOCALAPPDATA || require('node:os').homedir(), 'AIRE-Toolkit', 'codex')};
  const results = [];
  for (const role of roles) {
    const fixture = load(role);
    const args = [...flags, '--roles', (fixture.roles || [role]).join(',')];
    if (role !== 'knowledge') args.push('--no-knowledge');
    if (fixture.artifact) args.push('--artifact', path.join(root, fixture.artifact));
    if (fixture.diff) args.push('--diff', path.join(root, fixture.diff));
    let output;
    await orchestrate([...args, '--', fixture.question], {root, env, tools: {}, output: value => { output = value; }});
    if (output.mode === 'dry-run') { results.push({role, mode: 'dry-run', tasks: output.tasks.map(task => task.role)}); continue; }
    results.push(verdict(role, fixture, output));
    console.error(`AIRE aceite ${role}: ${results.at(-1).passed ? 'OK' : 'FALHOU'} (${results.at(-1).status})`);
  }
  console.log(JSON.stringify(results, null, 2));
  return results.every(item => item.passed !== false) ? 0 : 1;
}

if (require.main === module) {
  main(process.argv.slice(2)).then(code => { process.exitCode = code; }).catch(error => { console.error('AIRE:', error.message); process.exitCode = 2; });
}
module.exports = {verdict, load};
