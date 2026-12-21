'use strict';
// Validação dos relatórios dos papéis AIRE (agents/output.schema.json) e dos requisitos
// de evidência por papel (campo evidence em agents/roles.json). Funções puras.

// Validador mínimo para as palavras-chave usadas em agents/output.schema.json.
function validateSchema(node, value, where = '$') {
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
    value.forEach((item, i) => errors.push(...validateSchema(node.items, item, `${where}[${i}]`)));
  }
  if (node.type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return [`${where}: não é objeto`];
    for (const key of node.required || []) if (!(key in value)) errors.push(`${where}.${key}: ausente`);
    for (const [key, item] of Object.entries(value)) {
      if (!node.properties[key]) { if (node.additionalProperties === false) errors.push(`${where}.${key}: não permitido`); continue; }
      errors.push(...validateSchema(node.properties[key], item, `${where}.${key}`));
    }
  }
  return errors;
}

// Remove campos null (variante estrita usada pelo Codex) antes de validar.
function dropNulls(value) {
  if (Array.isArray(value)) return value.map(dropNulls);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== null).map(([k, v]) => [k, dropNulls(v)]));
  }
  return value;
}

// Variante "strict" do schema: toda propriedade obrigatória; as opcionais aceitam null.
// Exigida por saídas estruturadas em modo estrito (Codex --output-schema).
function strictSchema(node) {
  if (Array.isArray(node)) return node.map(strictSchema);
  if (!node || typeof node !== 'object') return node;
  const out = {};
  for (const [key, value] of Object.entries(node)) {
    if (key === '$schema' || key === '$id') continue;
    out[key] = key === 'properties'
      ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, strictSchema(v)]))
      : strictSchema(value);
  }
  if (out.type === 'object' && out.properties) {
    const required = new Set(node.required || []);
    for (const [key, value] of Object.entries(out.properties)) {
      if (required.has(key)) continue;
      out.properties[key] = value.enum ? {...value, enum: [...value.enum, null]} : {...value, type: [value.type, 'null']};
    }
    out.required = Object.keys(out.properties);
    out.additionalProperties = false;
  }
  return out;
}

// Schema sem metadados, aceito por --json-schema do Claude Code.
function plainSchema(schema) {
  const {$schema, $id, ...rest} = schema;
  return rest;
}

// Extrai o último objeto JSON de um texto (bloco ```json``` ou objeto solto no fim).
function extractJson(text) {
  if (text && typeof text === 'object') return text;
  const source = String(text || '');
  const fences = [...source.matchAll(/```(?:json)?\s*\n([\s\S]*?)```/g)].map(m => m[1]);
  for (const block of fences.reverse()) { try { return JSON.parse(block); } catch { /* tenta o próximo */ } }
  for (let end = source.lastIndexOf('}'); end >= 0; end = source.lastIndexOf('}', end - 1)) {
    for (let start = source.lastIndexOf('{', end); start >= 0; start = source.lastIndexOf('{', start - 1)) {
      try { return JSON.parse(source.slice(start, end + 1)); } catch { /* amplia a janela */ }
    }
  }
  return null;
}

// Cada requisito é um campo de evidência; "a|b" aceita qualquer um dos dois.
// Vale para cada finding de relatório com status done.
function checkEvidence(report, requirements = []) {
  const errors = [];
  if (report.status !== 'done') return errors;
  if (!report.findings.length) errors.push('status done sem findings');
  report.findings.forEach((finding, i) => {
    for (const requirement of requirements) {
      const options = requirement.split('|');
      const ok = finding.evidence.some(item => options.some(key => item[key] !== undefined && item[key] !== ''));
      if (!ok) errors.push(`findings[${i}]: evidência sem ${options.join(' ou ')}`);
    }
  });
  return errors;
}

function sameSource(source, artifact) {
  const norm = value => String(value).replace(/\\/g, '/').toLowerCase();
  const a = norm(source), candidates = [artifact.path, artifact.relative, artifact.name].filter(Boolean).map(norm);
  return candidates.some(c => a === c || a.endsWith('/' + c) || c.endsWith('/' + a));
}

// SHA-256 citado para o artefato da missão precisa bater com o calculado no intake.
function checkArtifact(report, artifact) {
  if (!artifact) return [];
  const errors = [];
  report.findings.forEach((finding, i) => finding.evidence.forEach((item, j) => {
    if (item.sha256 && sameSource(item.source, artifact) && item.sha256 !== artifact.sha256) {
      errors.push(`findings[${i}].evidence[${j}]: sha256 diverge do artefato da missão`);
    }
  }));
  return errors;
}

// Validação completa de um relatório para uma tarefa.
function validateReport({schema, role, task, artifact, report}) {
  if (!report || typeof report !== 'object') return {report: null, errors: ['relatório JSON ausente']};
  const clean = dropNulls(report);
  const errors = validateSchema(schema, clean);
  if (errors.length) return {report: null, errors};
  if (clean.role !== role.id) errors.push(`role "${clean.role}" diferente de "${role.id}"`);
  errors.push(...checkEvidence(clean, role.evidence), ...checkArtifact(clean, artifact));
  return {report: errors.length ? null : clean, errors};
}

module.exports = {validateSchema, dropNulls, strictSchema, plainSchema, extractJson, checkEvidence, checkArtifact, validateReport};
