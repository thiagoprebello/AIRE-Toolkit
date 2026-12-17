'use strict';
// Uso: node scripts/claude-telemetry.js <saida.jsonl>
// Resume uma execução `claude -p --output-format stream-json --verbose` (tempo, turnos, tokens, chamadas por ferramenta).
const fs = require('node:fs');
const {summarizeStreamJson} = require('./lib/claude');

const [file, ...extra] = process.argv.slice(2);
if (!file || extra.length) {
  console.error('uso: node scripts/claude-telemetry.js <saida.jsonl>');
  process.exitCode = 2;
} else {
  const summary = summarizeStreamJson(fs.readFileSync(file, 'utf8'));
  console.log(JSON.stringify(summary, null, 2));
  if (!summary.result || summary.result.isError) process.exitCode = 1;
}
