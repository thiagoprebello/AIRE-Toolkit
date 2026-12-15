'use strict';
const {spawn} = require('node:child_process');
const {createInterface} = require('node:readline');
const path = require('node:path');
const {standardTools} = require('../config/context.json');
const root = path.resolve(__dirname, '..');

function catalog(profile) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['scripts/aire.js', 'start', '--mcp-profile', profile,
      'app-server', '--strict-config'], {cwd: root, stdio: ['pipe', 'pipe', 'inherit']});
    const send = request => child.stdin.write(JSON.stringify(request) + '\n');
    const timer = setTimeout(() => {
      child.kill();
      reject(Error(`timeout do catálogo ${profile}`));
    }, 30000);
    function done(error, result) {
      clearTimeout(timer);
      child.stdin.end();
      if (error) reject(error);
      else resolve(result);
    }
    child.on('error', error => done(error));
    child.on('exit', code => done(Error(`app-server encerrou com código ${code}`)));
    child.stdin.on('error', reject);
    createInterface({input: child.stdout}).on('line', line => {
      try {
        const {id, result, error} = JSON.parse(line);
        if (error) return done(Error(error.message));
        if (id === 1) {
          send({method: 'initialized'});
          send({id: 2, method: 'mcpServerStatus/list', params: {}});
        }
        if (id === 2) {
          const servers = Object.fromEntries(result.data.map(server => [server.name,
            {tools: Object.keys(server.tools).sort(), schemaBytes: Buffer.byteLength(JSON.stringify(server.tools))}]));
          done(null, servers);
        }
      } catch (error) { done(error); }
    });
    send({id: 1, method: 'initialize', params: {clientInfo: {name: 'aire-mcp-validation', version: '1.0'}}});
  });
}

async function main() {
  const standard = await catalog('standard');
  const full = await catalog('full');
  if (JSON.stringify(standard.rea?.tools) !== JSON.stringify([...standardTools].sort()) ||
    full.rea?.tools.length <= standardTools.length ||
    !standard.aire_knowledge?.tools.includes('search_knowledge') ||
    !full.aire_knowledge?.tools.includes('search_knowledge')) throw Error('catálogos inesperados');
  console.log(JSON.stringify({standard: standard.rea,
    full: {tools: full.rea.tools.length, schemaBytes: full.rea.schemaBytes}, knowledge: true}, null, 2));
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
