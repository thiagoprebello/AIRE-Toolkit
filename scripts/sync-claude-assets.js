'use strict';
// Uso: node scripts/sync-claude-assets.js [--check]
// Sem argumentos, regenera .claude/skills e .claude/agents. Com --check, só verifica (código 1 se divergir).
const path = require('node:path');
const {diffAssets, syncAssets} = require('./lib/claude-assets');

const root = path.resolve(__dirname, '..');
if (process.argv.includes('--check')) {
  const {expected, stale, extra} = diffAssets(root);
  console.log(JSON.stringify({expected: expected.size, stale, extra}, null, 2));
  if (stale.length || extra.length) process.exitCode = 1;
} else {
  const {written, extra} = syncAssets(root);
  console.log(JSON.stringify({written, extra}, null, 2));
  if (extra.length) console.error('Arquivos extras em .claude/ não vêm das fontes do AIRE; revise-os.');
}
