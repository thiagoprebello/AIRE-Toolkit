'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {DatabaseSync} = require('node:sqlite');
const {performance} = require('node:perf_hooks');
const {knowledge: settings} = require('../../config/intelligence.json');

const digest = value => createHash('sha256').update(value).digest('hex');
const tokens = value => value.normalize('NFKD').replace(/\p{M}/gu, '')
  .toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];

function embedding(words) {
  const vector = Buffer.alloc(512);
  for (const word of new Set(words)) {
    const hash = createHash('sha256').update(word).digest();
    const index = hash.readUInt16LE() % 4096;
    vector[index >> 3] |= 1 << (index & 7);
  }
  return vector;
}

function similarity(a, b) {
  let intersection = 0;
  let union = 0;
  for (let i = 0; i < a.length; i++) {
    const common = a[i] & b[i];
    const either = a[i] | b[i];
    if (either === 0) continue;
    for (let bit = 1; bit <= 128; bit <<= 1) {
      intersection += Number(Boolean(common & bit));
      union += Number(Boolean(either & bit));
    }
  }
  return intersection / (union || 1);
}

function chunks(source, content) {
  const lines = content.replace(/^\uFEFF/, '').split(/\r?\n/);
  if (source.toLowerCase().endsWith('.jsonl')) {
    return lines.flatMap((value, i) => {
      if (!value.trim()) return [];
      let record;
      try { record = JSON.parse(value); }
      catch { throw Error(`JSONL inválido em ${source}:${i + 1}`); }
      if (typeof record?.text !== 'string') throw Error(`Registro sem texto em ${source}:${i + 1}`);
      return [{line: i + 1, text: record.text, metadata: {
        id: record.id, timestamp: record.timestamp, category: record.category,
        version: record.version, build: record.build, hardware: record.hardware, evidence: record.evidence,
        supersedes: typeof record.supersedes === 'string' ? record.supersedes : undefined,
      }}];
    });
  }
  const sections = [];
  let start = 0;
  const metadata = {};
  if (lines[0] === '---') {
    const end = lines.indexOf('---', 1);
    if (end > 0) {
      for (const line of lines.slice(1, end)) {
        const field = /^(version|build|hardware|evidence):\s*(.+)$/.exec(line);
        if (field) metadata[field[1]] = field[2].trim().replace(/^(['"])(.*)\1$/, '$2');
      }
      start = end + 1;
    }
  }
  for (let i = start; i <= lines.length; i++) {
    if (i !== lines.length && !(i > start && (/^#{1,6} /.test(lines[i]) || i - start >= 25))) continue;
    const text = lines.slice(start, i).join('\n').trim();
    if (text) sections.push({line: start + 1, text, metadata});
    start = i;
  }
  return sections;
}

function refresh(db, root, scope, directory) {
  const previous = new Map(db.prepare('SELECT source, hash FROM sources WHERE scope = ?')
    .all(scope).map(row => [row.source, row.hash]));
  const removeChunks = db.prepare('DELETE FROM excerpts WHERE source = ?');
  const removeSource = db.prepare('DELETE FROM sources WHERE source = ?');
  const insertSource = db.prepare('INSERT INTO sources VALUES (?, ?, ?)');
  const insert = db.prepare('INSERT INTO excerpts VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  const info = fs.lstatSync(directory, {throwIfNoEntry: false});
  if (info && !info.isDirectory()) throw Error('diretório de memória inválido');
  const entries = info ? fs.readdirSync(directory, {withFileTypes: true}) : [];
  let updated = 0;
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (!entry.isFile() || !/\.(md|jsonl)$/i.test(entry.name)) continue;
    const file = path.join(directory, entry.name);
    const source = path.relative(root, file).split(path.sep).join('/');
    const bytes = fs.readFileSync(file);
    const hash = digest(bytes);
    const prior = previous.get(source);
    previous.delete(source);
    if (prior === hash) continue;
    removeChunks.run(source);
    removeSource.run(source);
    insertSource.run(source, scope, hash);
    for (const chunk of chunks(source, bytes.toString('utf8'))) {
      insert.run(chunk.text, source, scope, chunk.line, hash, digest(chunk.text),
        JSON.stringify(chunk.metadata), embedding(tokens(chunk.text)));
    }
    updated++;
  }
  for (const source of previous.keys()) {
    removeChunks.run(source);
    removeSource.run(source);
    updated++;
  }
  return updated;
}

function retrieve(root, query, project, options = {}) {
  const words = [...new Set(tokens(query))].slice(0, 32);
  if (words.length === 0) return {updated: 0, matches: [],
    ...(options.snapshot && {candidates: []}), ...(options.measure && {indexMs: 0})};
  const scopes = [['global', path.join(root, 'memory')]];
  if (project !== undefined) {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(project)) throw Error('projeto inválido');
    const projects = path.join(root, 'projects');
    const base = path.join(projects, project);
    const memory = path.join(base, 'memory');
    if (!fs.lstatSync(projects, {throwIfNoEntry: false})?.isDirectory() ||
        !fs.lstatSync(base, {throwIfNoEntry: false})?.isDirectory() ||
        !fs.lstatSync(memory, {throwIfNoEntry: false})?.isDirectory()) throw Error('memória de projeto não existe');
    scopes.push([`project:${project}`, memory]);
  }
  const state = path.join(root, 'logs');
  fs.mkdirSync(state, {recursive: true});
  const db = new DatabaseSync(path.join(root, settings.index));
  try {
    db.exec(`PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS sources(source TEXT PRIMARY KEY, scope TEXT, hash TEXT);
      CREATE VIRTUAL TABLE IF NOT EXISTS excerpts USING fts5(
        body, source UNINDEXED, scope UNINDEXED, line UNINDEXED, version UNINDEXED,
        digest UNINDEXED, metadata UNINDEXED, vector UNINDEXED,
        tokenize='unicode61 remove_diacritics 2'
      );
      BEGIN IMMEDIATE;`);
    let updated = 0;
    const indexStart = performance.now();
    for (const [scope, directory] of scopes) updated += refresh(db, root, scope, directory);
    const indexMs = performance.now() - indexStart;
    const vector = embedding(words);
    const allowed = scopes.map(([scope]) => scope);
    const where = `scope IN (${allowed.map(() => '?').join(',')})`;
    const lexical = db.prepare(`SELECT rowid FROM excerpts WHERE excerpts MATCH ? AND ${where}
      ORDER BY rank, rowid LIMIT 100`).all(words.map(word => `"${word}"`).join(' OR '), ...allowed);
    const ranks = new Map(lexical.map((row, i) => [row.rowid, 1 / (1 + i)]));
    const seen = new Set();
    const excerpts = db.prepare(`SELECT rowid, * FROM excerpts WHERE ${where}`).all(...allowed)
      .map(row => ({...row, metadata: JSON.parse(row.metadata)}));
    const superseded = new Set(excerpts.filter(row => row.metadata.supersedes)
      .map(row => JSON.stringify([row.scope, row.metadata.supersedes])));
    const current = excerpts.filter(row =>
      !superseded.has(JSON.stringify([row.scope, row.metadata.id])) &&
      ['version', 'build', 'hardware'].every(key => options[key] === undefined ||
        [row.metadata[key]].flat().some(value => typeof value === 'string' &&
          value.toLowerCase() === options[key].toLowerCase())));
    const matches = current
      .map(({vector: candidate, ...row}) => ({...row,
        score: (ranks.get(row.rowid) || 0) + similarity(vector, candidate)}))
      .filter(row => row.score > 0 && tokens(row.body).some(word => words.includes(word)))
      .sort((a, b) => b.score - a.score || a.source.localeCompare(b.source) || a.line - b.line)
      .filter(row => {
        if (seen.has(row.digest)) return false;
        seen.add(row.digest);
        return true;
      }).slice(0, options.limit ?? 10)
      .map(({body, source, scope, line, version, metadata, score}) => ({
        text: body, source, scope, line, sha256: version, metadata, score,
      }));
    db.exec('COMMIT');
    return {updated, matches, ...(options.measure && {indexMs}), ...(options.snapshot && {candidates: current.map(row => ({
      text: row.body, source: row.source, scope: row.scope, line: row.line,
      sha256: row.version, metadata: row.metadata, digest: row.digest,
    }))})};
  } finally {
    db.close();
  }
}

module.exports = {retrieve};
