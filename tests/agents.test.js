'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {diffAssets, listFiles} = require('../scripts/lib/claude-assets');

const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const contract = JSON.parse(read('agents/roles.json'));
const schema = JSON.parse(read('agents/output.schema.json'));
const {agents} = JSON.parse(read('config/intelligence.json'));
const ownedSkills = fs.readdirSync(path.join(root, '.agents', 'skills'));

function frontmatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(text);
  assert.ok(match, 'frontmatter ausente');
  const fields = {};
  let list = null;
  for (const line of match[1].split(/\r?\n/)) {
    const item = /^ {2}- (.+)$/.exec(line);
    if (item && list) { fields[list].push(item[1]); continue; }
    const [, key, value] = /^([A-Za-z]+):\s*(.*)$/.exec(line) || [];
    assert.ok(key, `linha inválida: ${line}`);
    if (value === '') { fields[key] = []; list = key; } else { fields[key] = value.startsWith('"') ? JSON.parse(value) : value; list = null; }
  }
  return fields;
}

// Validador mínimo para as palavras-chave usadas em agents/output.schema.json.
function validate(node, value, where = '$') {
  const errors = [];
  if (node.enum && !node.enum.includes(value)) errors.push(`${where}: fora do enum`);
  if (node.type === 'string') {
    if (typeof value !== 'string') return [`${where}: não é string`];
    if (node.minLength && value.length < node.minLength) errors.push(`${where}: vazio`);
    if (node.pattern && !new RegExp(node.pattern).test(value)) errors.push(`${where}: padrão`);
  }
  if (node.type === 'integer' && !Number.isInteger(value)) errors.push(`${where}: não é inteiro`);
  if (node.type === 'array') {
    if (!Array.isArray(value)) return [`${where}: não é array`];
    if (node.minItems && value.length < node.minItems) errors.push(`${where}: poucos itens`);
    value.forEach((item, i) => errors.push(...validate(node.items, item, `${where}[${i}]`)));
  }
  if (node.type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return [`${where}: não é objeto`];
    for (const key of node.required || []) if (!(key in value)) errors.push(`${where}.${key}: ausente`);
    for (const [key, item] of Object.entries(value)) {
      if (!node.properties[key]) { if (node.additionalProperties === false) errors.push(`${where}.${key}: não permitido`); continue; }
      errors.push(...validate(node.properties[key], item, `${where}.${key}`));
    }
  }
  return errors;
}

test('contrato tem exatamente os papéis do launcher, com todos os campos', () => {
  assert.deepEqual(contract.roles.map(role => role.id), agents.roles);
  for (const role of contract.roles) {
    for (const key of ['title', 'description', 'stopCriteria']) assert.ok(role[key]?.length > 20 || key === 'title', `${role.id}.${key}`);
    for (const key of ['responsibilities', 'nonGoals', 'skills', 'optionalSkills', 'tools', 'mcp']) assert.ok(Array.isArray(role[key]), `${role.id}.${key}`);
    assert.ok(role.responsibilities.length >= 2, role.id);
    assert.ok(['none', 'workspace'].includes(role.writeAccess), role.id);
    assert.ok(Number.isInteger(role.budget.maxTurns) && role.budget.maxTurns > 0, role.id);
    for (const skill of role.skills) assert.ok(ownedSkills.includes(skill), `${role.id}: skill ${skill}`);
    for (const server of role.mcp) assert.ok(['rea', 'aire_knowledge'].includes(server), `${role.id}: mcp ${server}`);
    for (const tool of role.tools) assert.match(tool, /^(Read|Grep|Glob|Bash|Edit|Write)$/, `${role.id}: ${tool}`);
    assert.ok(fs.existsSync(path.join(root, 'agents', `${role.id}.toml`)), `${role.id}.toml (Codex)`);
  }
  assert.equal(contract.output, 'agents/output.schema.json');
});

test('schema de saída aceita relatório válido e rejeita inválidos', () => {
  const report = {
    role: 'reverse', question: 'Qual o RVA de fixture_add?', status: 'done', confidence: 'high', hypotheses: [], gaps: [],
    findings: [{claim: 'fixture_add em RVA 0x1000', evidence: [{source: 'tests/fixtures/native/fixture_native.exe', address: '0x1000',
      sha256: '4fc21e69b6f476b8502b1070aab7c235473c86923342c1ca8a33adda0997329d', command: 'list_procedures'}]}],
  };
  assert.deepEqual(validate(schema, report), []);
  assert.notDeepEqual(validate(schema, {...report, status: 'ok'}), []);
  assert.notDeepEqual(validate(schema, {...report, findings: [{claim: 'sem evidência', evidence: []}]}), []);
  assert.notDeepEqual(validate(schema, {...report, extra: 1}), []);
  const {question, ...missing} = report;
  assert.notDeepEqual(validate(schema, missing), []);
});

test('.claude/skills e .claude/agents estão sincronizados com as fontes', () => {
  const {stale, extra} = diffAssets(root);
  assert.deepEqual({stale, extra}, {stale: [], extra: []}, 'rode node scripts/sync-claude-assets.js');
});

test('Claude Code descobre as skills AIRE pelo layout .claude/skills/<nome>/SKILL.md', () => {
  const skills = listFiles(path.join(root, '.claude', 'skills')).filter(name => name.endsWith('/SKILL.md'));
  assert.equal(skills.length, ownedSkills.length);
  for (const name of skills) {
    const fields = frontmatter(read(`.claude/skills/${name}`));
    assert.equal(fields.name, name.split('/')[0]);
    assert.ok(fields.description.length > 10);
  }
});

test('Claude Code descobre os papéis aire-* com frontmatter válido', () => {
  const files = fs.readdirSync(path.join(root, '.claude', 'agents')).sort();
  assert.deepEqual(files, agents.roles.map(id => `aire-${id}.md`).sort());
  for (const role of contract.roles) {
    const text = read(`.claude/agents/aire-${role.id}.md`);
    const fields = frontmatter(text);
    assert.equal(fields.name, `aire-${role.id}`);
    assert.equal(fields.description, role.description);
    assert.ok(!fields.name.includes(':') && !fields.name.startsWith('-'));
    for (const server of role.mcp) assert.ok(fields.tools.includes(`mcp__${server}__*`), `${role.id}: ${server}`);
    if (role.writeAccess === 'none') assert.match(fields.disallowedTools, /Edit, Write, NotebookEdit/);
    assert.deepEqual(fields.skills || [], role.skills);
    assert.match(text, /agents\/output\.schema\.json/);
  }
});

test('CLAUDE.md importa AGENTS.md', () => {
  assert.match(read('CLAUDE.md'), /^@AGENTS\.md$/m);
});
