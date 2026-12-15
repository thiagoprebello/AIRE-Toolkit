'use strict';
const path = require('node:path');
const {DatabaseSync} = require('node:sqlite');
const {performance} = require('node:perf_hooks');
const {retrieve} = require('./knowledge');
const {knowledge} = require('../../config/intelligence.json');

function rank(lexical, semantic, mode, limit) {
  const results = new Map();
  for (const list of mode === 'semantic' ? [semantic] : [lexical, semantic]) {
    const seen = new Set();
    let position = 0;
    for (const item of list) {
      if (seen.has(item.digest)) continue;
      seen.add(item.digest);
      const contribution = mode === 'semantic' ? item.score : 1 / (20 + ++position);
      const prior = results.get(item.digest);
      if (prior) prior.score += contribution;
      else results.set(item.digest, {...item, score: contribution});
      if (prior && item.semanticScore !== undefined) prior.semanticScore = item.semanticScore;
    }
  }
  return [...results.values()].sort((a, b) => b.score - a.score).slice(0, limit)
    .map(({digest, ...item}) => item);
}

function cosine(query, bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let dot = 0, norm = 0, queryNorm = 0;
  for (let i = 0; i < query.length; i++) {
    const value = view.getFloat32(i * 4, true);
    dot += query[i] * value;
    norm += value * value;
    queryNorm += query[i] * query[i];
  }
  return dot / Math.sqrt(norm * queryNorm);
}

async function search(root, query, project, options = {}) {
  const {mode = 'hybrid', limit = 10} = options;
  if (!['lexical', 'semantic', 'hybrid'].includes(mode)) throw Error('modo de busca inválido');
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw Error('limite inválido');
  const lexical = retrieve(root, query, project, {...options, measure: true, snapshot: mode !== 'lexical',
    limit: mode === 'hybrid' ? 100 : limit});
  const base = {updated: lexical.updated, mode: 'lexical', embedded: 0, indexMs: lexical.indexMs,
    matches: lexical.matches.slice(0, limit)};
  if (mode === 'lexical') return base;
  if (!lexical.candidates.length) return {...base, mode};
  let db;
  try {
    const {encoder, modelKey} = require('./encoder');
    const embed = await (options.factory || encoder)();
    const [vector] = await embed([query], 'query');
    const key = options.modelKey || modelKey;
    const indexStart = performance.now();
    db = new DatabaseSync(path.join(root, knowledge.index));
    db.exec(`PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS semantic_vectors(
        model TEXT NOT NULL, digest TEXT NOT NULL, vector BLOB NOT NULL,
        PRIMARY KEY(model,digest)
      );`);
    if (lexical.updated) db.exec('DELETE FROM semantic_vectors WHERE digest NOT IN (SELECT digest FROM excerpts)');
    const get = db.prepare('SELECT vector FROM semantic_vectors WHERE model=? AND digest=?');
    const put = db.prepare('INSERT OR REPLACE INTO semantic_vectors VALUES(?,?,?)');
    const candidates = new Map();
    for (const row of lexical.candidates) {
      const prior = candidates.get(row.digest);
      if (!prior || (prior.scope === 'global' && row.scope !== 'global')) candidates.set(row.digest, row);
    }
    const missing = [...candidates.values()].filter(row => get.get(key, row.digest)?.vector.length !== vector.length * 4);
    for (let offset = 0; offset < missing.length; offset += 8) {
      const batch = missing.slice(offset, offset + 8);
      const encoded = await embed(batch.map(row => row.text), 'passage');
      batch.forEach((row, i) => {
        const value = encoded[i];
        if (value.length !== vector.length) throw Error('dimensão divergente');
        put.run(key, row.digest, Buffer.from(value.buffer, value.byteOffset, value.byteLength));
      });
    }
    const indexMs = performance.now() - indexStart;
    const semantic = [...candidates.values()].map(row => {
      const score = cosine(vector, get.get(key, row.digest).vector);
      return {...row, score, ...(options.signals && {semanticScore: score})};
    })
      .filter(row => Number.isFinite(row.score)).sort((a, b) => b.score - a.score).slice(0, 100);
    const byLocation = new Map(lexical.candidates.map(row => [`${row.source}:${row.line}`, row.digest]));
    const lexicalHits = lexical.matches.map(row => ({...row, digest: byLocation.get(`${row.source}:${row.line}`)}));
    return {updated: lexical.updated, mode, embedded: missing.length, indexMs: lexical.indexMs + indexMs,
      matches: rank(lexicalHits, semantic, mode, limit)};
  } catch (error) {
    return {...base, fallback: error.code === 'ENOENT' ? 'modelo ou runtime ausente' : error.message};
  } finally {
    db?.close();
  }
}

module.exports = {search};
