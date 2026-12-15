'use strict';
const fs = require('fs');
const path = require('path');
const {spawnSync} = require('child_process');
const root = path.resolve(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root,'config','tools.json'),'utf8').replace(/^\uFEFF/,''));
const env = {...process.env, AIRE_ROOT: root, CODEX_HOME: path.join(process.env.LOCALAPPDATA, 'AIRE-Toolkit', 'codex')};
function find(dir, names, depth = 0) {
  if (depth > 8 || !fs.existsSync(dir)) return null;
  let entries; try { entries = fs.readdirSync(dir,{withFileTypes:true}); } catch { return null; }
  for (const name of names) { const entry = entries.find(e => e.isFile() && e.name.toLowerCase() === name.toLowerCase()); if(entry) return path.join(dir,entry.name); }
  for(const e of entries) if(e.isDirectory() && !e.isSymbolicLink()) { const found=find(path.join(dir,e.name),names,depth+1); if(found) return found; }
  return null;
}
const tools = Object.fromEntries(manifest.map(item => [item.id, find(path.join(root,item.folder),item.names)]));
if (tools.java) env.JAVA_HOME=path.dirname(path.dirname(tools.java));
if (tools.ghidra) env.GHIDRA_INSTALL_DIR=path.dirname(tools.ghidra);
env.PATH = [...new Set(Object.values(tools).filter(Boolean).map(p=>path.dirname(p))),env.PATH].join(path.delimiter);
const mode = process.argv[2] || 'doctor';
async function start(args, autonomy) {
 const {policyArgs, confirmFull} = require('./lib/autonomy');
 const {mcpProfiles: profiles, agents} = require('../config/intelligence.json');
 const {default: defaultProfile, ...catalogs} = profiles;
 const profile = args[0] === '--mcp-profile' ? args.splice(0, 2)[1] : defaultProfile;
 const enableAgents = args[0] === '--aire-agents';
 if (enableAgents) args.shift();
 if (!Object.hasOwn(catalogs, profile)) throw Error('use --mcp-profile standard ou full');
 if (!tools.codex) throw Error('Codex portátil ausente');
 const rea = path.join(root,'runtime','rea','node_modules','rea-agents','scripts','rea.mjs');
 if (!fs.existsSync(rea)) throw Error('REA ausente');
 const overrides = [
  ...policyArgs(autonomy, args),
  '-c','mcp_servers.rea.command='+JSON.stringify(process.execPath),
  '-c','mcp_servers.rea.args='+JSON.stringify([rea,'mcp']),
  '-c','mcp_servers.rea.env.REA_MCP_TOOL_CATALOG_PROFILE='+JSON.stringify(catalogs[profile]),
  '-c','mcp_servers.rea.env.JAVA_HOME='+JSON.stringify(env.JAVA_HOME || ''),
  '-c','mcp_servers.rea.env.GHIDRA_INSTALL_DIR='+JSON.stringify(env.GHIDRA_INSTALL_DIR || ''),
  '-c','mcp_servers.aire_knowledge.command='+JSON.stringify(process.execPath),
  '-c','mcp_servers.aire_knowledge.args='+JSON.stringify([path.join(root,'scripts','knowledge-mcp.js')]),
  '-c','mcp_servers.aire_knowledge.tool_timeout_sec=180',
 ];
 if (profile === 'standard') {
  const {standardTools} = require('../config/context.json');
  overrides.push('-c', 'mcp_servers.rea.enabled_tools='+JSON.stringify(standardTools));
 }
 if (enableAgents) {
  overrides.push('--enable', 'multi_agent_v2',
   '-c', `agents.max_threads=${agents.maxThreads}`, '-c', `agents.max_depth=${agents.maxDepth}`);
  for (const role of agents.roles) {
   overrides.push('-c', `agents.${role}.description=${JSON.stringify('Especialização AIRE: ' + role)}`,
    '-c', `agents.${role}.config_file=${JSON.stringify(path.join(root,'agents',role+'.toml'))}`);
  }
 }
 if (autonomy === 'full') {
  console.error('ATENÇÃO: Full desativa o sandbox. Comandos podem acessar arquivos, rede e credenciais disponíveis à sua conta.');
  const {createInterface} = require('node:readline/promises');
  const accepted = await confirmFull(Boolean(process.stdin.isTTY && process.stderr.isTTY), async () => {
   const input = createInterface({input: process.stdin, output: process.stderr});
   try { return await input.question('Digite ACESSO IRRESTRITO para iniciar: '); }
   finally { input.close(); }
  });
  if (!accepted) {
   console.error('Full cancelado. É necessária confirmação em um terminal.');
   return 2;
  }
 }
 fs.mkdirSync(env.CODEX_HOME,{recursive:true});
 return run(tools.codex,[...overrides,...args]);
}
function run(file,args,options={}) { const result=spawnSync(file,args,{env,cwd:root,stdio:'inherit',...options}); if(result.error) { console.error(result.error.message); return 1; } return result.status ?? 1; }
function doctor() {
 console.log('AIRE ROOT:',root); console.log('Codex state:',env.CODEX_HOME);
 for(const item of manifest) console.log(`${tools[item.id] ? 'FOUND' : 'MISSING'} ${item.id}: ${tools[item.id] || item.folder}`);
 for (const [id,args] of [['node',['--version']],['codex',['--version']],['python',['--version']],['java',['--version']],['git',['--version']]]) if(tools[id]) { console.log(`--- ${id}`); run(tools[id],args); }
 const rea=path.join(root,'runtime','rea','node_modules','rea-agents','scripts','rea.mjs');
 if(fs.existsSync(rea)) { console.log('--- rea'); run(process.execPath,[rea,'--version']); }
 const dir=path.join(root,'.agents','skills'); const skills=fs.readdirSync(dir,{withFileTypes:true}).filter(e=>e.isDirectory() && fs.existsSync(path.join(dir,e.name,'SKILL.md'))); console.log(`Skill directories: ${skills.length}`);
 console.log('FOUND reports presence. See VALIDATION.md for validated workflows.');
}
if(mode==='tool') { const id=process.argv[3]; const args=process.argv.slice(4); let handled=false; try { handled=require('./cli').cli(process.argv.slice(3),{root,tools,doctor,env}); } catch(e) {console.error('AIRE:',e.message);process.exitCode=2;handled=true;} if(handled) { if (typeof handled.then === 'function') handled.catch(error => { console.error('AIRE:', error.message); process.exitCode = 2; }); } else if(id==='rea') { const script=path.join(root,'runtime','rea','node_modules','rea-agents','scripts','rea.mjs'); if(!fs.existsSync(script)) { console.error('REA ausente'); process.exitCode=1; } else process.exitCode=run(process.execPath,[script,...args]); } else if(!tools[id] || !tools[id].toLowerCase().endsWith('.exe')) { console.error('Ferramenta executável indisponível:',id); process.exitCode=1; } else process.exitCode=run(tools[id],args); }
else if(mode==='doctor') doctor();
else if(['start','start-safe','start-full'].includes(mode)) {
 const autonomy = {start: 'work', 'start-safe': 'safe', 'start-full': 'full'}[mode];
 start(process.argv.slice(3), autonomy).then(code => { process.exitCode = code; })
  .catch(error => { console.error('AIRE:', error.message); process.exitCode = 2; });
}
else if(mode==='shell') {console.log('AIRE PATH ativo apenas neste processo.');process.exitCode=run(process.env.ComSpec || 'cmd.exe',['/k']);}
else if(mode==='setup') {
 const args = process.argv.slice(3);
 doctor();
 const rea = path.join(root,'runtime','rea','node_modules','rea-agents','scripts','rea.mjs');
 const coreOnly = args.length === 1 && args[0] === '--core';
 if (args.length && !coreOnly) {
  console.error('Usage: Setup.cmd [--core]');
  process.exitCode = 2;
 } else if (!coreOnly && (!['codex', 'node', 'java', 'ghidra'].every(id => tools[id]) || !fs.existsSync(rea))) {
  console.error('Provider prerequisites are missing. See INSTALLATION.md or run Setup.cmd --core.');
  process.exitCode = 1;
 } else {
  process.exitCode = run(process.execPath, ['--test', '--test-isolation=none', 'tests/*.test.js']);
 }
}
else if(mode==='update') {
 const [, , , action, directory, ...extra] = process.argv;
 if (!action) {
  console.log('Usage: Update.cmd check-stage <staged-directory>. See INSTALLATION.md.');
 } else {
  try {
   if (action !== 'check-stage' || !directory || extra.length) throw Error('uso: Update.cmd check-stage <diretório>');
   const stage = fs.realpathSync(directory);
   if (stage.toLowerCase() === fs.realpathSync(root).toLowerCase()) throw Error('use uma cópia em staging');
   const node = find(path.join(stage, 'runtime', 'node'), ['node.exe']);
   const entry = path.join(stage, 'scripts', 'aire.js');
   if (!node || !fs.existsSync(entry)) throw Error('staging sem Node portátil ou launcher');
   const tests = path.join(stage, 'tests');
   if (!fs.existsSync(tests) || !fs.readdirSync(tests, {withFileTypes: true})
    .some(item => item.isFile() && item.name.endsWith('.test.js'))) {
    throw Error('staging sem arquivos de teste');
   }
   console.log('Staging:', stage);
   const options = {cwd: stage, env: {...process.env, AIRE_ROOT: stage}};
   const setup = run(node, [entry, 'setup'], options);
   process.exitCode = setup;
  } catch (error) {
   console.error('AIRE:', error.message);
   process.exitCode = 2;
  }
 }
}
else {console.error('Modo desconhecido:',mode);process.exitCode=2;}
