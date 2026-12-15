'use strict';
const {spawn} = require('node:child_process');
const {createInterface} = require('node:readline');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const directory = path.join(root, '.agents', 'skills');
const expected = fs.readdirSync(directory, {withFileTypes: true})
  .filter(entry => entry.isDirectory() && fs.existsSync(path.join(directory, entry.name, 'SKILL.md')))
  .map(entry => entry.name);
const child = spawn(process.execPath, [path.join(__dirname, 'aire.js'), 'start', 'app-server'], {
  cwd: root, stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true,
});
const lines = createInterface({input: child.stdout});
let verified = false;
const send = value => child.stdin.write(JSON.stringify(value) + '\n');
const timer = setTimeout(() => {
  console.error('Timeout do inventário Codex');
  child.kill();
}, 20000);
child.stdin.on('error', error => { if (!verified) console.error(error.message); });
child.on('exit', () => {
  clearTimeout(timer);
  if (!verified) process.exitCode = 1;
});
child.on('error', error => {
  clearTimeout(timer);
  console.error(error.message);
  process.exitCode = 1;
});
lines.on('line', line => {
  const event = JSON.parse(line);
  if (event.error) {
    console.error(event.error.message);
    child.stdin.end();
    return;
  }
  if (event.id === 1) {
    send({method: 'initialized'});
    send({id: 2, method: 'skills/list', params: {cwds: [root], forceReload: true}});
  }
  if (event.id !== 2) return;
  const inventories = event.result.data;
  const workspace = inventories.flatMap(entry => entry.skills)
    .filter(skill => !path.relative(directory, skill.path).startsWith('..'));
  const found = workspace.filter(skill => skill.enabled).map(skill => skill.name).sort();
  const missing = expected.filter(name => !found.includes(name));
  const errors = inventories.flatMap(entry => entry.errors)
    .filter(error => !path.relative(directory, error.path).startsWith('..'));
  verified = missing.length === 0 && errors.length === 0;
  console.log(JSON.stringify({expected: expected.length, found, missing, errors}, null, 2));
  child.stdin.end();
});
send({id: 1, method: 'initialize', params: {clientInfo: {name: 'aire-validation', version: '1.0'}}});
