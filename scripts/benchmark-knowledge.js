'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {performance} = require('node:perf_hooks');
const {search} = require('./lib/semantic-search');
const {knowledge} = require('../config/intelligence.json');
const fixture = require('../tests/fixtures/knowledge-evaluation.json');

async function main() {
  const logs = path.resolve(__dirname, '../logs');
  fs.mkdirSync(logs, {recursive: true});
  const workspace = fs.mkdtempSync(path.join(logs, 'knowledge-benchmark-'));
  const k = 3;
  const report = {fixture: 'tests/fixtures/knowledge-evaluation.json', k, queries: fixture.queries.length,
    records: fixture.records.length, modes: []};
  for (const mode of ['lexical', 'semantic', 'hybrid']) {
    const root = path.join(workspace, mode);
    fs.mkdirSync(path.join(root, 'memory'), {recursive: true});
    fs.writeFileSync(path.join(root, 'memory', 'knowledge.jsonl'),
      fixture.records.map(row => JSON.stringify(row)).join('\n'));
    const start = performance.now();
    const cold = await search(root, fixture.queries[0].text, undefined, {mode, limit: k});
    if (cold.mode !== mode) throw Error(`${mode}: ${cold.fallback}`);
    const coldMs = performance.now() - start;
    const rows = [];
    let peakRssBytes = process.memoryUsage().rss;
    for (const query of fixture.queries) {
      const queryStart = performance.now();
      const result = await search(root, query.text, undefined, {mode, limit: k});
      if (result.mode !== mode) throw Error(result.fallback);
      const latencyMs = performance.now() - queryStart;
      peakRssBytes = Math.max(peakRssBytes, process.memoryUsage().rss);
      const ids = result.matches.map(row => row.metadata.id);
      const first = ids.findIndex(id => query.relevant.includes(id));
      const hits = ids.filter(id => query.relevant.includes(id)).length;
      rows.push({query: query.text, ids, precision: hits / k, recall: hits / query.relevant.length,
        reciprocalRank: first < 0 ? 0 : 1 / (first + 1), latencyMs,
        contextBytes: Buffer.byteLength(result.matches.map(row => row.text).join('\n'))});
    }
    const average = key => rows.reduce((sum, row) => sum + row[key], 0) / rows.length;
    report.modes.push({mode, precisionAtK: average('precision'), recallAtK: average('recall'),
      mrrAtK: average('reciprocalRank'), meanLatencyMs: average('latencyMs'),
      firstQueryMs: coldMs, indexUpdateMs: cold.indexMs, embedded: cold.embedded,
      peakSampledRssBytes: peakRssBytes, indexBytes: fs.statSync(path.join(root, knowledge.index)).size,
      meanContextBytes: average('contextBytes'), rows});
    fs.writeFileSync(path.join(workspace, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  }
  console.log(path.relative(path.resolve(__dirname, '..'), path.join(workspace, 'report.json')));
  console.table(report.modes.map(({rows, ...mode}) => mode));
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
