'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {register, inspect} = require('../scripts/lib/projects');
const {append} = require('../scripts/lib/intelligence');
const {retrieve} = require('../scripts/lib/knowledge');

test('registers external software and isolates the resulting project memory', () => {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'aire-projects-'));
  try {
    const root = path.join(scratch, 'toolkit');
    const target = path.join(scratch, 'calculator');
    fs.mkdirSync(target);
    fs.writeFileSync(path.join(target, 'CMakeLists.txt'), 'project(example)');
    fs.writeFileSync(path.join(target, 'main.cpp'), 'int main() { return 0; }');
    const tools = {ghidra: 'installed'};
    const result = register(root, 'sample', target, tools);
    assert.deepEqual(result.technologies, ['C++', 'C/C++']);
    assert.ok(result.tools.some(tool => tool.id === 'ghidra' && tool.available));
    assert.deepEqual(inspect(root, 'sample', tools), result);
    assert.throws(() => register(root, 'sample', target, tools), /já existe/);
    assert.throws(() => register(root, '../escape', target, tools), /Invalid/);
    append(root, 'project', 'sample', 'evidence', 'The calculator passed the range check.');
    assert.equal(retrieve(root, 'calculator').matches.length, 0);
    assert.equal(retrieve(root, 'calculator', 'sample').matches.length, 1);
    assert.deepEqual(fs.readdirSync(target).sort(), ['CMakeLists.txt', 'main.cpp']);
  } finally {
    fs.rmSync(scratch, {recursive: true, force: true});
  }
});
