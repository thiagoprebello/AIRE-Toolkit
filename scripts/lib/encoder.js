'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {semantic: model} = require('../../config/intelligence.json').knowledge;

const root = path.resolve(__dirname, '../..');
const modelKey = `e5-q8:${model.revision}:mean-l2-v1`;
let ready;

async function verify(file, expected) {
  const hash = createHash('sha256');
  for await (const bytes of fs.createReadStream(file)) hash.update(bytes);
  if (hash.digest('hex') !== expected) throw Error(`checksum inválido: ${path.basename(file)}`);
}

async function load() {
  const runtime = path.join(root, model.runtime);
  const models = path.join(runtime, 'models');
  await verify(path.join(root, 'config', 'semantic', 'package-lock.json'), model.lockSha256);
  for (const [file, expected] of Object.entries(model.sha256)) {
    await verify(path.join(models, model.directory, file), expected);
  }
  if (process.platform !== 'win32' || process.arch !== 'x64') throw Error('encoder validado para Windows x64');
  const ort = path.join(runtime, 'node_modules', 'onnxruntime-node');
  const ortMetadata = JSON.parse(fs.readFileSync(path.join(ort, 'package.json'), 'utf8'));
  if (ortMetadata.version !== model.onnxruntimeNode) throw Error('versão do ONNX Runtime divergente');
  for (const [file, expected] of Object.entries(model.nativeSha256)) {
    await verify(path.join(ort, 'bin', 'napi-v3', 'win32', 'x64', file), expected);
  }
  const location = path.join(runtime, 'node_modules', '@huggingface', 'transformers');
  const metadata = JSON.parse(fs.readFileSync(path.join(location, 'package.json'), 'utf8'));
  if (metadata.version !== model.transformers) throw Error('versão do runtime de embeddings divergente');
  const {env, pipeline} = require(require.resolve('@huggingface/transformers', {paths: [runtime]}));
  env.allowRemoteModels = false;
  env.allowLocalModels = true;
  env.useFSCache = false;
  env.localModelPath = models;
  const extract = await pipeline('feature-extraction', model.directory, {
    dtype: 'q8', device: 'cpu', local_files_only: true,
    session_options: {intraOpNumThreads: 4, interOpNumThreads: 1},
  });
  return async (texts, kind) => {
    const result = await extract(texts.map(text => `${kind}: ${text.slice(0, 8000)}`),
      {pooling: 'mean', normalize: true});
    if (result.data.length !== texts.length * model.dimensions) throw Error('dimensão inválida do modelo');
    return Array.from({length: texts.length}, (_, i) =>
      Float32Array.from(result.data.slice(i * model.dimensions, (i + 1) * model.dimensions)));
  };
}

function encoder() {
  ready ??= load().catch(error => { ready = undefined; throw error; });
  return ready;
}

module.exports = {encoder, modelKey};
