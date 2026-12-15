'use strict';
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const categories=new Set(['evidence','hypothesis','failure','solution','investigation','skill-proposal','host']);
const workflows={
 reverse:{description:'Engenharia reversa orientada por evidências',tools:['rea','ghidra','x64dbg'],skills:['aire-reverse-engineering','reverse-engineer-anything'],terms:['reverse','revers','engenharia']},
 source:{description:'Análise estática de código-fonte',tools:['rea'],skills:['reverse-engineer-anything'],terms:['source','fonte','código','codigo']},
 binary:{description:'Inspeção estática de binário',tools:['rea','ghidra'],skills:['aire-reverse-engineering'],terms:['binary','binário','binario','executável','executavel']},
 debug:{description:'Depuração controlada',tools:['x64dbg','procmon'],skills:['aire-crash-analysis'],terms:['debug','depura']},
 crash:{description:'Investigação de falha',tools:['x64dbg','procmon','rgd'],skills:['aire-crash-analysis'],terms:['crash','falha','travamento']},
 shaders:{description:'Investigação de shaders e pipeline',tools:['renderdoc','rga'],skills:['aire-shader-debugging'],terms:['shader','pipeline','renderização','renderizacao']},
 amd:{description:'Otimização AMD',tools:['rga','rgp','presentmon'],skills:['aire-amd-optimization'],terms:['amd','radeon','gpu']},
 recompilation:{description:'Recompilação orientada por evidências',tools:['rea','ghidra'],skills:['aire-recompilation'],terms:['recompil','portabilidade']},
 benchmark:{description:'Benchmark com baseline',tools:['presentmon'],skills:['aire-benchmark'],terms:['benchmark','frametime','fps']},
 regression:{description:'Comparação de regressões',tools:['presentmon'],skills:['aire-benchmark'],terms:['regress','comparação','comparacao']}
};
function sha(file){return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');}
function scan(target){const p=path.resolve(target); const s=fs.statSync(p); if(!s.isFile()) throw Error('scan exige um arquivo regular'); if(s.size>268435456) throw Error('arquivo excede limite de 256 MiB'); return {path:p,size:s.size,sha256:sha(p),extension:path.extname(p).toLowerCase()};}
function plan(kind,request,tools,root){if(!workflows[kind]) throw Error('workflow desconhecido');const w=workflows[kind];return {workflow:kind,description:w.description,request,tools:w.tools.map(id=>({id,available:Boolean(tools[id])})),skills:w.skills.map(id=>({id,available:fs.existsSync(path.join(root,'.agents','skills',id,'SKILL.md'))})),knowledge:read(root,'global').slice(-10),execution:'Nenhuma ferramenta executada; revise o alvo, autorização e evidências antes de iniciar.'};}
function choose(text){const lower=text.toLowerCase(); const ranked=Object.entries(workflows).map(([id,w])=>({id,score:w.terms.reduce((n,t)=>n+(lower.includes(t)?1:0),0)})).sort((a,b)=>b.score-a.score); return ranked[0].score?ranked[0].id:null;}
function memoryFile(root,scope,project){if(scope==='global')return path.join(root,'memory','knowledge.jsonl'); if(scope==='project' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(project||'')) return path.join(root,'projects',project,'memory','knowledge.jsonl'); throw Error('escopo inválido; use global ou project e identificador simples');}
function append(root,scope,project,category,text){if(!categories.has(category))throw Error('categoria inválida: '+[...categories].join(', '));if(!text || text.length>4000)throw Error('texto deve ter entre 1 e 4000 caracteres');const file=memoryFile(root,scope,project);if(scope==='project'&&!fs.existsSync(path.dirname(file)))throw Error('memória de projeto não existe');fs.mkdirSync(path.dirname(file),{recursive:true});const item={id:crypto.randomUUID(),timestamp:new Date().toISOString(),category,text};fs.appendFileSync(file,JSON.stringify(item)+'\n',{encoding:'utf8',mode:0o600});return item;}
function read(root,scope,project){const file=memoryFile(root,scope,project);if(!fs.existsSync(file))return [];return fs.readFileSync(file,'utf8').split(/\r?\n/).filter(Boolean).map((line,i)=>{try{return JSON.parse(line)}catch{throw Error('registro inválido na linha '+(i+1))}});}
module.exports={workflows,scan,plan,choose,append,read};
