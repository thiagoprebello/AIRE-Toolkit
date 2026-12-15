'use strict';
const fs = require('node:fs');
const path = require('node:path');
const logs = path.resolve(__dirname, '../logs');
const required = ['search_knowledge', 'open_binary', 'list_procedures', 'close_binary'];
const relevant = new Set([...required, 'binary_session']);
const read = name => fs.readFileSync(path.join(logs, name), 'utf8').replace(/^\uFEFF/, '');

function measure(profile) {
  const events = read(`context-mcp-${profile}.jsonl`).trim().split(/\r?\n/).map(line => JSON.parse(line));
  const time = JSON.parse(read(`context-mcp-${profile}-time.json`));
  const completed = events.filter(event => event.type === 'item.completed').map(event => event.item);
  const calls = completed.filter(item => item.type === 'mcp_tool_call');
  const successful = calls.filter(item => item.status === 'completed' && !item.error);
  const usage = events.filter(event => event.type === 'turn.completed').map(event => event.usage);
  const tokens = key => usage.length ? usage.reduce((sum, turn) => sum + (turn[key] || 0), 0) : null;
  return {
    profile, runs: 1, elapsedMs: time.elapsedMs, calls: calls.map(({tool, status}) => ({tool, status})),
    selectionPrecision: calls.length ? calls.filter(call => relevant.has(call.tool)).length / calls.length : null,
    completed: time.exitCode === 0 && required.every(tool => successful.some(call => call.tool === tool)),
    inputTokens: tokens('input_tokens'), cachedInputTokens: tokens('cached_input_tokens'),
    outputTokens: tokens('output_tokens'),
  };
}

const report = ['standard', 'full'].map(measure);
fs.writeFileSync(path.join(logs, 'context-mcp-comparison.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
