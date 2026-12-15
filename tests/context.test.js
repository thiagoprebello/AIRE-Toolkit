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
