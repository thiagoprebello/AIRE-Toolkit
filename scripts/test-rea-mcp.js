'use strict';
const {spawn} = require('node:child_process');
const {createInterface} = require('node:readline');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const profile = process.argv[2] || 'full';
if (!['full', 'hot-cold'].includes(profile)) throw Error('perfil inválido');
const server = spawn(process.execPath, [path.join(root,
  'runtime/rea/node_modules/rea-agents/scripts/rea.mjs'), 'mcp'], {
  cwd: root, stdio: ['pipe', 'pipe', 'inherit'],
  env: {...process.env, REA_MCP_TOOL_CATALOG_PROFILE: profile},
});
const tool = 'analyze_javascript_application';
const send = payload => server.stdin.write(JSON.stringify({jsonrpc: '2.0', ...payload}) + '\n');
const call = (id, method, params) => send({id, method, params});
let passed = false;
let refreshed = false;
function finish(error) {
  if (error) console.error(error);
  server.kill();
}
const timer = setTimeout(() => finish('MCP timeout'), 120000);
server.on('exit', () => {
  clearTimeout(timer);
  process.exitCode = passed ? 0 : 1;
});
server.on('error', error => {
  clearTimeout(timer);
  console.error(error.message);
  process.exitCode = 1;
});
server.stdin.on('error', error => { if (!passed) finish(error.message); });
createInterface({input: server.stdout}).on('line', line => {
  try {
    const {id, method, result, error} = JSON.parse(line);
    if (error || result?.isError) throw Error(error?.message || JSON.stringify(result.content));
    if (method === 'notifications/tools/list_changed') refreshed = true;
    if (id === 1) {
      console.log('initialize:', Boolean(result));
      send({method:'notifications/initialized'});
      call(2, 'tools/list', {});
    }
    if (id === 2) {
      console.log('tools:', result.tools.length);
      if (profile === 'hot-cold') {
        if (result.tools.some(item => item.name === tool)) throw Error('ferramenta fria anunciada antes da seleção');
        call(3, 'tools/call', {name: 'discover_tools', arguments: {names: [tool]}});
      }
    }
    if (id === 3) call(4, 'tools/list', {});
    if (id === 4 || (id === 2 && profile === 'full')) {
      if (!result.tools.some(item => item.name === tool)) throw Error('ferramenta esperada indisponível');
      call(5, 'tools/call', {name: tool, arguments: {
        input_path: path.join(root, 'tests', 'fixtures', 'javascript'), detail: 'summary',
      }});
    }
    if (id === 5) {
      if (!result?.content?.length) throw Error('resposta sem conteúdo de análise');
      console.log('list_changed:', refreshed);
      console.log('response:', JSON.stringify(result).slice(0, 500));
      passed = true;
      finish();
    }
  } catch (error) {
    finish(error.message);
  }
});
call(1, 'initialize', {protocolVersion:'2025-03-26', capabilities:{}, clientInfo:{name:'aire-test',version:'1.0'}});
