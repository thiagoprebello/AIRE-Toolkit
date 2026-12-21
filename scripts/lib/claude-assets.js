'use strict';
// Gera os artefatos do Claude Code a partir das fontes únicas do AIRE:
//   .agents/skills/<nome>/  -> .claude/skills/<nome>/   (cópia byte a byte)
//   agents/roles.json       -> .claude/agents/aire-<id>.md
const fs = require('node:fs');
const path = require('node:path');

const header = '<!-- Gerado por scripts/sync-claude-assets.js a partir de agents/roles.json. Não edite à mão. -->';

function listFiles(directory, base = directory) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, {withFileTypes: true}).flatMap(entry => {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) return listFiles(full, base);
    return entry.isFile() ? [path.relative(base, full).split(path.sep).join('/')] : [];
  }).sort();
}

// Compara ignorando CRLF/LF: o Git no Windows pode converter finais de linha no checkout.
function sameText(a, b) {
  const normalize = buffer => buffer.toString('latin1').replace(/\r\n/g, '\n');
  return a.equals(b) || normalize(a) === normalize(b);
}

function mcpPattern(server) { return `mcp__${server}__*`; }

function renderAgent(role, schemaPath) {
  const tools = [...role.tools, ...role.mcp.map(mcpPattern)];
  const disallowed = role.writeAccess === 'none' ? ['Edit', 'Write', 'NotebookEdit'] : [];
  const lines = ['---', `name: aire-${role.id}`, `description: ${JSON.stringify(role.description)}`,
    `tools: ${tools.join(', ')}`];
  if (disallowed.length) lines.push(`disallowedTools: ${disallowed.join(', ')}`);
  if (role.skills.length) lines.push('skills:', ...role.skills.map(skill => `  - ${skill}`));
  lines.push(`maxTurns: ${role.budget.maxTurns}`, 'model: inherit', '---', header, '',
    `# ${role.title} (papel AIRE \`${role.id}\`)`, '',
    'Siga AGENTS.md. Trabalhe apenas com software autorizado e fixtures próprias.', '',
    '## Responsabilidades', ...role.responsibilities.map(item => `- ${item}`), '',
    '## Fora do escopo', ...role.nonGoals.map(item => `- ${item}`), '');
  if (role.optionalSkills.length) {
    lines.push('## Skills opcionais', `Não fazem parte deste repositório: vêm dos pacotes REA ou Superpowers (ver SKILLS.md). Use-as só se aparecerem nas skills disponíveis; senão siga as skills AIRE acima: ${role.optionalSkills.join(', ')}.`, '');
  }
  lines.push('## Acesso',
    role.writeAccess === 'none'
      ? '- Somente leitura. Alterações ficam com o agente principal; proponha-as no relatório.'
      : '- Escrita restrita ao workspace.',
    `- Ferramentas: ${tools.join(', ')}.`, '',
    '## Critério de parada', role.stopCriteria, `Orçamento: no máximo ${role.budget.maxTurns} turnos.`, '',
    '## Formato de entrega',
    `Termine com um único bloco JSON válido contra \`${schemaPath}\`: \`role\` = "${role.id}", \`question\`, \`status\` (done | blocked | insufficient-evidence), \`findings[]\` com \`claim\` e \`evidence[]\` (\`source\`, \`line\` ou \`address\`, \`sha256\`, \`command\`), \`hypotheses[]\`, \`gaps[]\` e \`confidence\` (low | medium | high).`,
    'Se faltar ferramenta ou pré-requisito, use status blocked e explique o motivo em gaps.', '');
  return lines.join('\n');
}

// Definição do papel no formato --agents do Claude Code (JSON), para execuções em modo --restricted,
// que não carregam .claude/agents nem .claude/skills: o corpo vira prompt e as skills vão embutidas.
function agentDefinition(root, role, schemaPath) {
  const text = renderAgent(role, schemaPath);
  const body = text.slice(text.indexOf('\n---\n', 4) + 5).replace(header + '\n', '');
  const skills = role.skills.map(name => {
    const file = path.join(root, '.agents', 'skills', name, 'SKILL.md');
    const skill = fs.readFileSync(file, 'utf8').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').trim();
    return `\n## Skill ${name}\n${skill}\n`;
  });
  const definition = {description: role.description, prompt: body + skills.join(''),
    tools: [...role.tools, ...role.mcp.map(mcpPattern)], maxTurns: role.budget.maxTurns, model: 'inherit'};
  if (role.writeAccess === 'none') definition.disallowedTools = ['Edit', 'Write', 'NotebookEdit'];
  return definition;
}

// Devolve o mapa caminho-relativo -> conteúdo esperado para tudo o que é gerado.
function expectedAssets(root) {
  const files = new Map();
  const skills = path.join(root, '.agents', 'skills');
  for (const name of listFiles(skills)) {
    files.set(`.claude/skills/${name}`, fs.readFileSync(path.join(skills, name)));
  }
  const contract = JSON.parse(fs.readFileSync(path.join(root, 'agents', 'roles.json'), 'utf8'));
  for (const role of contract.roles) {
    files.set(`.claude/agents/aire-${role.id}.md`, Buffer.from(renderAgent(role, contract.output)));
  }
  return files;
}

// Compara o esperado com o que existe em .claude/skills e .claude/agents.
function diffAssets(root) {
  const expected = expectedAssets(root);
  const present = new Set([
    ...listFiles(path.join(root, '.claude', 'skills')).map(name => `.claude/skills/${name}`),
    ...listFiles(path.join(root, '.claude', 'agents')).map(name => `.claude/agents/${name}`),
  ]);
  const stale = [];
  for (const [name, bytes] of expected) {
    const full = path.join(root, name);
    if (!present.has(name) || !sameText(fs.readFileSync(full), bytes)) stale.push(name);
  }
  const extra = [...present].filter(name => !expected.has(name)).sort();
  return {expected, stale, extra};
}

function syncAssets(root) {
  const {expected, stale, extra} = diffAssets(root);
  for (const name of stale) {
    fs.mkdirSync(path.dirname(path.join(root, name)), {recursive: true});
    fs.writeFileSync(path.join(root, name), expected.get(name));
  }
  return {written: stale, extra};
}

module.exports = {renderAgent, agentDefinition, expectedAssets, diffAssets, syncAssets, listFiles};
