'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const root = path.resolve(__dirname, '..');
const fixtures = new Map([
  ['tests/fixtures/native/fixture.exe', 'ba6ff3d7e6d489fa1945f8301823f87822c0f78c2423133d5ca46223290ceb01'],
  ['tests/fixtures/native/fixture_native.exe', '4fc21e69b6f476b8502b1070aab7c235473c86923342c1ca8a33adda0997329d'],
]);
const privatePath = /(?:^|\/)(?:runtime|tools|logs|benchmarks|memory|projects|node_modules|\.codex|\.aws)(?:\/|$)|(?:^|\/)(?:\.env(?:\.|$)|[^/]*auth\.json$)|\.(?:sqlite\d*|db|dmp|pem|pfx|key|sav|zip|log)$/i;
const sensitiveContent = [
  /\b(?:gh[pousr]_[A-Za-z0-9]{24,}|github_pat_[A-Za-z0-9_]{30,}|sk-[A-Za-z0-9_-]{24,}|AKIA[A-Z0-9]{16})\b/,
  /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----/,
  /[A-Z]:[\\/]Users[\\/]|[A-Z]:[\\/]AIRE(?:[- ]Toolkit)|DESKTOP-[A-Z0-9]{4,}/i,
];

function verify(name, bytes) {
  if (privatePath.test(name)) throw Error(`Private or dependency path: ${name}`);
  if (fixtures.has(name)) {
    if (createHash('sha256').update(bytes).digest('hex') !== fixtures.get(name)) throw Error(`Fixture hash mismatch: ${name}`);
    return;
  }
  if (bytes.includes(0) || /\.(?:exe|dll|node|so|bin|wasm|onnx)$/i.test(name)) throw Error(`Unexpected binary: ${name}`);
  const text = bytes.toString('utf8');
  if (sensitiveContent.some(pattern => pattern.test(text))) {
    throw Error(`Private data pattern: ${name}`);
  }
}

let total = 0;
let size = 0;
let revisions = 0;
function entry(name, bytes) {
  verify(name, bytes);
  total++;
  size += bytes.length;
}
function walk(directory) {
  for (const item of fs.readdirSync(directory, {withFileTypes: true})) {
    if (directory === root && item.name === '.git') continue;
    const full = path.join(directory, item.name);
    const name = path.relative(root, full).split(path.sep).join('/');
    if (item.isDirectory()) walk(full);
    else if (item.isFile()) entry(name, fs.readFileSync(full));
    else throw Error(`Unexpected file type: ${name}`);
  }
}

if (process.argv.includes('--git')) {
  const git = (...args) => execFileSync('git', args, {cwd: root});
  const commits = git('rev-list', '--all').toString().trim().split(/\r?\n/);
  revisions = commits.length;
  if (process.argv.includes('--initial') && revisions !== 1) throw Error('Expected a single local release root commit');
  const head = git('rev-parse', 'HEAD').toString().trim();
  const audited = new Set();
  for (const commit of new Set([head, ...commits])) {
    const tree = git('ls-tree', '-rz', commit).toString().split('\0').filter(Boolean);
    for (const line of tree) {
      const [info, name] = line.split('\t');
      const [mode, kind, hash] = info.split(' ');
      if ((mode !== '100644' && mode !== '100755') || kind !== 'blob') throw Error(`Unexpected Git entry: ${name}`);
      const key = `${hash}:${name}`;
      if (audited.has(key)) continue;
      audited.add(key);
      const bytes = git('cat-file', 'blob', hash);
      if (commit === head) entry(name, bytes);
      else verify(name, bytes);
    }
  }
} else {
  walk(root);
}
console.log(JSON.stringify({files: total, bytes: size, revisions, scope: revisions ? 'git history' : 'staging tree'}));
