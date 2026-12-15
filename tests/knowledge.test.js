'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {retrieve} = require('../scripts/lib/knowledge');
const {search} = require('../scripts/lib/semantic-search');

test('rank semântico recupera sinônimos sem interseção lexical e filtra build', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aire-semantic-'));
  try {
    fs.mkdirSync(path.join(root, 'memory'));
    fs.writeFileSync(path.join(root, 'memory/knowledge.jsonl'), [
      {id: 'a', build: '2', hardware: 'RDNA3', text: 'pipeline compilation'},
      {id: 'b', build: '1', hardware: 'RDNA3', text: 'obsolete compilation'},
    ].map(x => JSON.stringify(x)).join('\n'));
    const factory = async () => async texts => texts.map(() => new Float32Array([1, 0]));
    const options = {mode: 'hybrid', build: '2', hardware: 'rdna3', factory, modelKey: 'fixture'};
    const found = await search(root, 'compilação de sombreadores', undefined, options);
    assert.equal(found.mode, 'hybrid');
    assert.deepEqual(found.matches.map(x => x.metadata.id), ['a']);
    assert.equal(found.embedded, 1);
    assert.equal((await search(root, 'compilação', undefined, options)).embedded, 0);
    const fallback = await search(root, 'pipeline', undefined, {...options,
      factory: async () => { throw Error('missing'); }});
    assert.equal(fallback.mode, 'lexical');
    assert.equal(fallback.matches[0].metadata.id, 'a');
    fs.writeFileSync(path.join(root, 'memory/PROBE.md'),
      '---\nversion: "3"\nbuild: 2\nhardware: RDNA3\n---\n# Resultado\nFrame scheduling');
    const tagged = await search(root, 'scheduling', undefined, {mode: 'lexical', version: '3', build: '2'});
    assert.equal(tagged.matches[0].line, 6);
    assert.equal(tagged.matches[0].metadata.hardware, 'RDNA3');
  } finally {
    fs.rmSync(root, {recursive: true, force: true});
  }
});

test('recupera fontes vigentes, deduplica e respeita escopo', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aire-knowledge-'));
  try {
    const write = (name, content) => {
      const file = path.join(root, name);
      fs.mkdirSync(path.dirname(file), {recursive: true});
      fs.writeFileSync(file, content);
    };
    write('memory/INDEX.md', 'cache global');
    write('projects/A/memory/CONTEXT.md', 'cache AMD');
    write('projects/A/memory/COPY.md', 'cache AMD');
    write('projects/B/memory/CONTEXT.md', 'cache Vulkan');
    const results = retrieve(root, 'cache', 'A');
    assert.equal(results.matches.length, 2);
    assert.ok(results.matches.every(hit => !hit.source.includes('/B/')));
    assert.equal(results.updated, 3);
    assert.equal(retrieve(root, 'cache', 'A').updated, 0);
    write('projects/A/memory/CONTEXT.md', 'pipeline Direct3D');
    fs.unlinkSync(path.join(root, 'projects/A/memory/COPY.md'));
    assert.equal(retrieve(root, 'AMD', 'A').matches.length, 0);
    assert.equal(retrieve(root, 'Direct3D', 'A').matches.length, 1);
    const serialize = records => records.map(record => JSON.stringify(record)).join('\n');
    write('memory/knowledge.jsonl', serialize([{id: 'one', text: 'driver global'}]));
    write('projects/A/memory/knowledge.jsonl', serialize([
      {id: 'one', text: 'driver preliminar'},
      {id: 'two', text: 'driver confirmado', supersedes: 'one'},
    ]));
    assert.deepEqual(retrieve(root, 'driver', 'A').matches.map(hit => hit.text).sort(),
      ['driver confirmado', 'driver global']);
    assert.throws(() => retrieve(root, 'cache', '../B'), /projeto/);
  } finally {
    fs.rmSync(root, {recursive: true, force: true});
  }
});
