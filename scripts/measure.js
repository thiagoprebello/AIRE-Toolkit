'use strict';
// Mede o tempo de parede de N execuções de uma fixture JavaScript própria.
// Restrito a arquivos .js sob tests/fixtures do diretório atual, para poder ser pré-aprovado
// ao papel amd em execuções headless sem liberar o shell.
// Uso: node scripts/measure.js <execuções 1-20> <tests/fixtures/...js>
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawnSync} = require('node:child_process');

function resolveFixture(cwd, target) {
  const base = fs.realpathSync(path.join(cwd, 'tests', 'fixtures'));
  const file = fs.realpathSync(path.resolve(cwd, target));
  if (!file.startsWith(base + path.sep) || path.extname(file).toLowerCase() !== '.js') {
    throw Error('só arquivos .js sob tests/fixtures');
  }
  return file;
}

function measure(cwd, runs, target) {
  if (!Number.isInteger(runs) || runs < 1 || runs > 20) throw Error('execuções deve ser inteiro entre 1 e 20');
  const file = resolveFixture(cwd, target);
  const ms = [];
  for (let i = 0; i < runs; i++) {
    const start = process.hrtime.bigint();
    const result = spawnSync(process.execPath, [file], {cwd, stdio: 'ignore', timeout: 60000});
    const elapsed = Number(process.hrtime.bigint() - start) / 1e6;
    if (result.status !== 0) throw Error(`execução ${i + 1} terminou com código ${result.status}`);
    ms.push(Number(elapsed.toFixed(2)));
  }
  const sorted = [...ms].sort((a, b) => a - b);
  return {
    file: path.relative(cwd, file).split(path.sep).join('/'),
    sha256: crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),
    runs, ms, medianMs: sorted[Math.floor((runs - 1) / 2)], minMs: sorted[0], maxMs: sorted.at(-1),
    node: process.version, cpu: os.cpus()[0]?.model || 'desconhecida', platform: `${process.platform}-${process.arch}`,
    method: 'tempo de parede por processo (process.hrtime), inclui inicialização do Node',
  };
}

if (require.main === module) {
  try {
    const [runs, target, ...extra] = process.argv.slice(2);
    if (!target || extra.length) throw Error('uso: node scripts/measure.js <execuções 1-20> <tests/fixtures/...js>');
    console.log(JSON.stringify(measure(process.cwd(), Number(runs), target), null, 2));
  } catch (error) { console.error('AIRE:', error.message); process.exitCode = 2; }
}
module.exports = {measure, resolveFixture};
