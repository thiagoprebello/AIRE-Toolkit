'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const allowed = /^(?:memory|projects\/[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}\/memory)\/[a-zA-Z0-9][a-zA-Z0-9_-]*\.(?:md|jsonl)$/i;
const reserved = /\/(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|\/)/i;

function backup(root, output) {
  const projects = fs.readdirSync(path.join(root, 'projects'), {withFileTypes: true});
  const directories = ['memory', ...projects.filter(entry => entry.isDirectory())
    .map(entry => `projects/${entry.name}/memory`)];
  const files = [];
  for (const directory of directories) {
    const folder = path.join(root, directory);
    if (!fs.lstatSync(folder, {throwIfNoEntry: false})?.isDirectory()) continue;
    for (const entry of fs.readdirSync(folder, {withFileTypes: true})) {
      const name = `${directory}/${entry.name}`;
      if (!entry.isFile() || !allowed.test(name) || reserved.test(name)) continue;
      const bytes = fs.readFileSync(path.join(root, name));
      files.push({name, sha256: hash(bytes), content: bytes.toString('base64')});
    }
  }
  if (!files.length) throw Error('nenhuma fonte de memória encontrada');
  fs.writeFileSync(output, JSON.stringify({version: 1, files}) + '\n', {flag: 'wx', mode: 0o600});
  return {files: files.length};
}

function restore(archive, destination) {
  const backup = JSON.parse(fs.readFileSync(archive, 'utf8'));
  if (backup.version !== 1 || !Array.isArray(backup.files) || !backup.files.length) throw Error('formato de backup inválido');
  const names = new Set();
  const files = backup.files.map(({name, sha256, content}) => {
    if (typeof name !== 'string' || !allowed.test(name) || reserved.test(name) ||
        names.has(name.toLowerCase())) throw Error('caminho de backup inválido');
    names.add(name.toLowerCase());
    if (typeof content !== 'string') throw Error('conteúdo de backup inválido');
    const bytes = Buffer.from(content, 'base64');
    if (bytes.toString('base64') !== content || hash(bytes) !== sha256) throw Error('hash de backup inválido');
    return {name, bytes};
  });
  fs.mkdirSync(destination);
  for (const {name, bytes} of files) {
    const target = path.join(destination, name);
    fs.mkdirSync(path.dirname(target), {recursive: true});
    fs.writeFileSync(target, bytes, {flag: 'wx', mode: 0o600});
  }
  return {files: files.length};
}

module.exports = {backup, restore};
