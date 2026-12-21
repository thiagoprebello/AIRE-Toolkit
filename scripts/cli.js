'use strict';
const fs=require('node:fs'),path=require('node:path');
const core=require('./lib/intelligence');
function output(value){console.log(JSON.stringify(value,null,2));}
function cli(args,ctx){const [command,...rest]=args; const {root,tools}=ctx;
 switch(command){
 case 'help': console.log('AIRE: help, doctor, version, tools, skills, project, report, scan <arquivo>, plan [--project <id>] <tarefa>, orchestrate [--engine claude|codex] [--roles a,b] [--artifact <arquivo>] [--diff <arquivo>] [--run] <tarefa>, mission list|show <id>, accept <papel|all> [--run], knowledge [--project <id>] <consulta>, verify [--project <id>] <arquivo> <consulta>, fixture <JavaScript|PE x64|shader>, backup <arquivo>, restore <backup> <diretório-novo>, reverse|shaders|crash|benchmark <tarefa>, memory list <global|project> [projeto], memory add <global|project> <projeto|-> <categoria> <texto>. Para ferramentas: aire <id> [args].');return true;
 case 'version': if(rest.length)throw Error('version não aceita argumentos'); output({name:'AIRE Toolkit',version:require('../config/intelligence.json').version,node:process.version});return true;
 case 'tools': if(rest.length)throw Error('tools não aceita argumentos');output(Object.entries(tools).map(([id,p])=>({id,available:Boolean(p),path:p&&path.relative(root,p)})));return true;
 case 'skills': {if(rest.length)throw Error('skills não aceita argumentos');const base=path.join(root,'.agents','skills');output(fs.readdirSync(base,{withFileTypes:true}).filter(e=>e.isDirectory()&&fs.existsSync(path.join(base,e.name,'SKILL.md'))).map(e=>({name:e.name,path:path.relative(root,path.join(base,e.name,'SKILL.md'))})));return true;}
 case 'scan': if(rest.length!==1)throw Error('uso: aire scan <arquivo>');output(core.scan(rest[0]));return true;
 case 'fixture': {
   if (!rest.length) throw Error('uso: aire fixture <JavaScript|PE x64|shader>');
   const report = require('./lib/evaluation').fixture(root, rest.join(' '), ctx);
   output(report);
   if (!report.passed) process.exitCode = 1;
   return true;
 }
 case 'verify': {
   const project = rest[0] === '--project' ? rest.splice(0, 2)[1] : undefined;
   if (rest.length < 2) throw Error('uso: aire verify [--project <id>] <arquivo> <consulta>');
   const [target, ...terms] = rest;
   const report = require('./lib/evaluation').verify(root, target, terms.join(' '), project);
   output(report);
   if (!report.passed) process.exitCode = 1;
   return true;
 }
 case 'plan': {
   const project = rest[0] === '--project' ? rest.splice(0, 2)[1] : undefined;
   if (!rest.length) throw Error('uso: aire plan [--project <id>] <tarefa>');
   const request = rest.join(' '), id = core.choose(request);
   if (!id) throw Error('não foi possível determinar workflow; especifique a tarefa');
   const plan = core.plan(id, request, tools, root);
   return require('./lib/semantic-search').search(root, request, project).then(result => {
     plan.knowledge = result.matches;
     plan.knowledgeMode = result.mode;
     if (result.fallback) plan.knowledgeFallback = result.fallback;
     output(plan);
   });
 }
 case 'orchestrate':
   return require('./lib/orchestrate-cli').orchestrate(rest, {...ctx, output}).then(code => { if (code) process.exitCode = code; });
 case 'accept':
   return require('./lib/acceptance').accept(rest, ctx).then(code => { if (code) process.exitCode = code; });
 case 'mission':
   require('./lib/orchestrate-cli').mission(rest, {...ctx, output});
   return true;
 case 'knowledge': {
   const options = {};
   const flags = new Set(['project', 'mode', 'version', 'build', 'hardware', 'limit']);
   while (rest[0]?.startsWith('--')) {
     const key = rest.shift().slice(2);
     if (!key) break;
     const value = rest.shift();
     if (!flags.has(key) || !value || value.startsWith('--')) throw Error('opção inválida: ' + key);
     options[key] = key === 'limit' ? Number(value) : value;
   }
   if (!rest.length) throw Error('uso: aire knowledge [opções] <consulta>');
   return require('./lib/semantic-search').search(root, rest.join(' '), options.project, options).then(output);
 }
 case 'reverse': case 'shaders': case 'crash': case 'benchmark': if(!rest.length)throw Error('informe a investigação desejada');output(core.plan(command,rest.join(' '),tools,root));return true;
 case 'doctor': if(rest.length)throw Error('doctor não aceita argumentos');ctx.doctor();return true;
 case 'backup':
   if (rest.length !== 1) throw Error('uso: aire backup <arquivo-novo>');
   output(require('./lib/backup').backup(root, rest[0]));
   return true;
 case 'restore':
   if (rest.length !== 2) throw Error('uso: aire restore <backup> <diretório-novo>');
   output(require('./lib/backup').restore(...rest));
   return true;
 case 'project': {const [action,name]=rest;if(action==='register'&&rest.length===3){output(require('./lib/projects').register(root,name,rest[2],tools));return true;}if(action==='inspect'&&rest.length===2){output(require('./lib/projects').inspect(root,name,tools));return true;}if(action==='list'&&rest.length===1){const base=path.join(root,'projects');output((fs.existsSync(base)?fs.readdirSync(base,{withFileTypes:true}):[]).filter(x=>x.isDirectory()).map(x=>x.name));return true;}if(action==='create'&&rest.length===2&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(name)){const base=path.join(root,'projects',name);if(fs.existsSync(base))throw Error('projeto já existe');fs.mkdirSync(path.join(base,'memory'),{recursive:true});fs.writeFileSync(path.join(base,'memory','CONTEXT.md'),`# ${name}\n\nProjeto criado localmente. Registre escopo, autorização, versões e hashes antes da análise.\n`,{flag:'wx'});output({project:name,path:path.relative(root,base)});return true;}throw Error('uso: aire project list | create <id> | register <id> <directory> | inspect <id>');}
 case 'report': {const [scope,project]=rest;if(!scope || rest.length>2 || (scope==='global'&&project) || (scope==='project'&&!project))throw Error('uso: aire report <global|project> [projeto]');const records=core.read(root,scope,project);const counts={};for(const x of records)counts[x.category]=(counts[x.category]||0)+1;output({scope,project:project||null,total:records.length,categories:counts,generated:new Date().toISOString()});return true;}
 case 'memory': {const [action,scope,project,...tail]=rest;if(action==='list'){if(!scope || (scope==='global'&&project) || (scope==='project'&&!project) || tail.length)throw Error('uso: aire memory list <global|project> [projeto]');output(core.read(root,scope,project));return true;}if(action==='add'){if(rest.length<5)throw Error('uso: aire memory add <global|project> <projeto|-> <categoria> <texto>');const [category,...text]=tail;if(scope==='global'&&project!=='-')throw Error('use - no lugar de projeto global');output(core.append(root,scope,project,category,text.join(' ')));return true;}throw Error('ação de memory deve ser list ou add');}
 default:return false;
 }
}
module.exports={cli};
