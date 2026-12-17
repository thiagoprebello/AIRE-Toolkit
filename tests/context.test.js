'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {packContext, route} = require('../scripts/lib/context');

test('contexto limita bytes, preserva referências e rejeita candidato fraco', () => {
  const hit = (id, semanticScore, category) => ({
    source: 'memory/fixture.jsonl', scope: 'global', line: id, sha256: 'a'.repeat(64),
    text: ' evidência'.repeat(200), metadata: {category}, semanticScore,
  });
  const result = packContext({mode: 'hybrid', matches: [
    hit(1, .95, 'evidence'), hit(2, .94, 'hypothesis'), hit(3, .1, 'failure'),
  ]}, {byteBudget: 1800, query: 'inspecionar PE x64'}, 0.8);
  assert.ok(Buffer.byteLength(JSON.stringify(result)) <= 1800);
  assert.deepEqual(result.excerpts.map(row => row.line), [1, 2]);
  assert.equal(result.excerpts[0].kind, 'evidence');
  assert.equal(result.excerpts[1].kind, 'hypothesis');
  assert.equal(result.rejected, 1);
  assert.ok(route('analisar PE x64 no Ghidra').tools.includes('open_binary'));
});

test('com root, a seleção sugere só skills instaladas e lista as ausentes', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aire-skills-'));
  fs.mkdirSync(path.join(root, '.agents', 'skills', 'aire-reverse-engineering'), {recursive: true});
  fs.writeFileSync(path.join(root, '.agents', 'skills', 'aire-reverse-engineering', 'SKILL.md'), '---\n');
  const query = 'analisar PE x64 no Ghidra';
  assert.ok(route(query).skills.includes('reverse-engineer-anything'), 'sem root mantém o comportamento anterior');
  assert.deepEqual(route(query, root).skills, ['aire-reverse-engineering']);
  assert.deepEqual(route(query, root).unavailableSkills, ['reverse-engineer-anything']);
  fs.mkdirSync(path.join(root, '.claude', 'skills', 'reverse-engineer-anything'), {recursive: true});
  fs.writeFileSync(path.join(root, '.claude', 'skills', 'reverse-engineer-anything', 'SKILL.md'), '---\n');
  assert.deepEqual(route(query, root).skills, ['aire-reverse-engineering', 'reverse-engineer-anything']);
  assert.deepEqual(route(query, root).unavailableSkills, []);
  fs.rmSync(root, {recursive: true});
});
