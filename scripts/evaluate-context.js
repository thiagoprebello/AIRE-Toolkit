'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {performance} = require('node:perf_hooks');
const {search} = require('./lib/semantic-search');
const {packContext} = require('./lib/context');
const config = require('../config/context.json');
const old = require('../tests/fixtures/knowledge-evaluation.json');
const fixture = require('../tests/fixtures/context-evaluation.json');

async function main() {
  const logs = path.resolve(__dirname, '../logs');
  fs.mkdirSync(logs, {recursive: true});
  const root = fs.mkdtempSync(path.join(logs, 'context-eval-'));
  fs.mkdirSync(path.join(root, 'memory'));
  const records = [...old.records, ...fixture.records.map(([id, text]) => ({id, text}))];
  fs.writeFileSync(path.join(root, 'memory/knowledge.jsonl'), records.map(row => JSON.stringify(row)).join('\n'));
  const sample = async queries => {
    const rows = [];
    for (const {text, relevant} of queries) {
      const result = await search(root, text, undefined, {mode: 'hybrid', signals: true, limit: config.candidateLimit});
      if (result.mode !== 'hybrid') throw Error(result.fallback || 'encoder indisponível');
      rows.push({text, relevant, result});
    }
    return rows;
  };
  const calibration = await sample(fixture.calibration);
  function acceptance(rows, floor) {
    return rows.map(({text, relevant, result}) => {
      const context = packContext(result, {query: text, byteBudget: config.byteBudget}, floor);
      const ids = context.excerpts.map(hit => hit.evidence.id);
      return {text, ids, relevant, passed: relevant.length ? ids.some(id => relevant.includes(id)) : ids.length === 0,
        bytes: Buffer.byteLength(JSON.stringify(context))};
    });
  }
  const scores = calibration.flatMap(row => row.result.matches.map(hit => hit.semanticScore)).filter(Number.isFinite);
  const thresholds = [...new Set([0, ...scores, 1])].sort((a, b) => a - b);
  const candidates = thresholds.slice(1).map((value, i) => (value + thresholds[i]) / 2);
  const best = candidates.map(floor => ({floor, correct: acceptance(calibration, floor).filter(row => row.passed).length}))
    .sort((a, b) => b.correct - a.correct || a.floor - b.floor)[0];
  const holdout = await sample(fixture.holdout);
  const positive = fixture.holdout.filter(row => row.relevant.length);
  const ranking = [];
  for (const mode of ['lexical', 'semantic', 'hybrid']) {
    const rows = [];
    for (const {text, relevant} of positive) {
      const start = performance.now();
      const result = await search(root, text, undefined, {mode, limit: 3});
      if (result.mode !== mode) throw Error(result.fallback || 'modo divergente');
      const ids = result.matches.map(hit => hit.metadata.id);
      const position = ids.findIndex(id => relevant.includes(id));
      rows.push({text, ids, hits: ids.filter(id => relevant.includes(id)).length,
        recall: ids.filter(id => relevant.includes(id)).length / relevant.length,
        reciprocalRank: position < 0 ? 0 : 1 / (position + 1), ms: performance.now() - start});
    }
    const average = field => rows.reduce((sum, row) => sum + row[field], 0) / rows.length;
    ranking.push({mode, precisionAt3: average('hits') / 3, recallAt3: average('recall'),
      mrrAt3: average('reciprocalRank'), meanMs: average('ms'), rows});
  }
  const report = {records: records.length, calibratedFloor: best.floor, installedFloor: config.semanticFloor,
    calibration: acceptance(calibration, best.floor), holdout: acceptance(holdout, best.floor), ranking};
  const file = path.join(root, 'report.json');
  fs.writeFileSync(file, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({file: path.relative(process.cwd(), file), records: records.length,
    calibratedFloor: best.floor, calibrationPassed: best.correct,
    holdoutPassed: report.holdout.filter(row => row.passed).length,
    ranking: ranking.map(({rows, ...summary}) => summary)}, null, 2));
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
