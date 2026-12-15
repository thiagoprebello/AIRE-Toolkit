'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {backup, restore} = require('../scripts/lib/backup');

test('backup restaura bytes e rejeita alteração e destino existente', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aire-backup-'));
  try {
    fs.mkdirSync(path.join(root, 'memory'));
    fs.mkdirSync(path.join(root, 'projects'));
    const source = path.join(root, 'memory', 'INDEX.md');
    fs.writeFileSync(source, '# Memória portátil\n');
    fs.writeFileSync(path.join(root, 'memory', 'auth.json'), 'fixture omitida');
    const archive = path.join(root, 'snapshot.json');
    const output = path.join(root, 'restored');
    assert.equal(backup(root, archive).files, 1);
    assert.throws(() => backup(root, archive), /EEXIST/);
    assert.equal(restore(archive, output).files, 1);
    assert.deepEqual(fs.readFileSync(path.join(output, 'memory', 'INDEX.md')), fs.readFileSync(source));
    assert.throws(() => restore(archive, output), /EEXIST/);
    const broken = JSON.parse(fs.readFileSync(archive));
    broken.files[0].content = 'YQ==';
    fs.writeFileSync(archive, JSON.stringify(broken));
    assert.throws(() => restore(archive, path.join(root, 'broken')), /hash/);
    assert.equal(fs.existsSync(path.join(root, 'broken')), false);
  } finally {
    fs.rmSync(root, {recursive: true, force: true});
  }
});
